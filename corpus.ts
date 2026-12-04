"use strict";

// THE CORPUS: what the index stores and the editor re-reads. One scope, one file
// parsed into components, and the blocking keys that make a comparison possible
// without a full cross product. Both the worker (whole project) and the rule
// (one live file, against the stored corpus) go through these functions.
//
// WHICH files the index owns is ESLint's answer, not an option of this tool: the
// walk asks ESLint's config about one probe file per directory, the same question
// `eslint .` asks.

import * as path from "node:path";
import fs from "node:fs/promises";

import { ESLint } from "eslint";

import { relPosix, walk } from "@md-code/utils/fs";

import { ANY_PATH, PROBE_FILE, RULE_ID, SCOPE_FILE_SUFFIXES, SCOPE_SKIP_DIRS } from "@md-code/component-uniqueness/constants";

import { inComponentsFolder } from "@md-code/component-uniqueness/config/paths";
import { buildCandidate } from "@md-code/component-uniqueness/normalize/candidate";
import { parseComponents, setLiveSource } from "@md-code/component-uniqueness/playgrounds/framework";

// ── THE SCOPE: WHICH FILES THIS RULE OWNS ───────────────────────────────────
// The question "is this file part of the rule's territory" is not ours to answer:
// the linter owns the answer, and it is exactly one call — `calculateConfigForFile`.
// A file whose config resolves to `undefined` is not linted, and the rule may still
// be off in the config it does get (see `ruleEnabled`).
//
// THE DIRECTORY WALK IS GENERIC. `walk` from `@md-code/utils/fs` lists the files;
// the only policy here is the two folders ESLint itself never lints
// (`SCOPE_SKIP_DIRS`). A directory the config ignores is dropped whole once,
// through the floored probe below, so its files are never asked about one by one.
//
// THE FLOORED INSTANCE. `isPathIgnored` in ESLint 9 is literally
// `calculateConfigForFile(path) === undefined`, and a directory path matches no
// `files` pattern at all — the root and every folder answer "ignored". So the
// ignore question is asked of the same linter with one extra `{ files: ["**"] }`
// block, which matches every path the config does not ignore. If the probe name
// inside a directory has no config there either, an ignore pattern is the only
// reason left.
//
// PATHS ARE POSIX AND ROOT-RELATIVE. The manifest compares paths as strings, so a
// file list from Windows must spell a nested file `sub/d.ts`, not `sub\d.ts`.

/** One file the index contains, as its manifest spells it. */
type ScopeEntry = {
	// Root-relative, POSIX separators — the form the manifest compares.
	path: string;
	mtimeMs: number;
	size: number;
};

/**
 * The two questions about a path: which config applies to it, and whether the
 * directories it holds are dropped by `ignores`. Different answers, different
 * calls.
 */
type ScopeProbe = {
	// undefined when no configuration matches the path — the linter would not lint it.
	configFor(abs: string): Promise<unknown | undefined>;
	// True only for an `ignores` match: the directory's files are not walked at all.
	ignored(abs: string): Promise<boolean>;
};

/** A rule's entry in `config.rules`: a severity, or `[severity, ...options]`. */
const severityOf = (entry: unknown): unknown => (Array.isArray(entry) ? entry[0] : entry);

/** `off`, `0` and "no entry" all mean the same thing: this rule is not there. */
const isOn = (entry: unknown): boolean => {
	const severity = severityOf(entry);
	if (severity === undefined || severity === null) return false;
	if (typeof severity === "number") return severity !== 0;

	return severity !== "off" && severity !== "0";
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Whether `rule` is live for a path whose config this is. */
const ruleEnabled = (config: unknown, rule: string): boolean => {
	if (!isRecord(config)) return false;
	const rules = config.rules;
	if (!isRecord(rules)) return false;

	return isOn(rules[rule]);
};

/**
 * The files of the index: what the linter lints under `rule` in `cwd`, sorted by
 * their root-relative POSIX path. A file is kept when its own config exists and
 * `rule` is live in it; a directory `probe.ignored` names is skipped whole.
 */
async function indexFiles(options: {
	cwd: string;
	probe: ScopeProbe;
	rule: string;
}): Promise<ScopeEntry[]> {
	const { cwd, probe, rule } = options;
	const files = walk(cwd, { exts: SCOPE_FILE_SUFFIXES, ignoreDirs: SCOPE_SKIP_DIRS, dot: true });
	const pruned = new Map<string, boolean>();
	const isIgnored = async (dir: string): Promise<boolean> => {
		const known = pruned.get(dir);
		if (known !== undefined) return known;
		const answer = await probe.ignored(dir);
		pruned.set(dir, answer);

		return answer;
	};
	const entries: ScopeEntry[] = [];
	for (const abs of files) {
		if (await isIgnored(path.dirname(abs))) continue;
		if (!ruleEnabled(await probe.configFor(abs), rule)) continue;
		const stat = await statOf(abs);
		if (stat === undefined) continue;
		entries.push({ path: relPosix(cwd, abs), mtimeMs: stat.mtimeMs, size: stat.size });
	}
	entries.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));

	return entries;
}

/** `stat`, or undefined when the file vanished between the walk and the call. */
const statOf = async (file: string): Promise<{ mtimeMs: number; size: number } | undefined> => {
	try {
		return await fs.stat(file);
	} catch {
		return undefined;
	}
};

/**
 * A probe backed by a real linter instance anchored on `cwd`. The ignore question
 * gets its own instance — the same config plus `{ files: [ANY_PATH] }` — built on
 * the first `ignored` call, so a caller that never prunes never pays for it.
 */
async function eslintProbeOf(cwd: string): Promise<ScopeProbe> {
	const eslint = new ESLint({ cwd });
	let floored: InstanceType<typeof ESLint> | undefined;
	const ignoreProbe = (): InstanceType<typeof ESLint> => {
		floored ??= new ESLint({ cwd, overrideConfig: [{ files: [ANY_PATH] }] });

		return floored;
	};

	return {
		configFor: async (abs: string): Promise<unknown | undefined> => eslint.calculateConfigForFile(abs),
		// `undefined` for the probe name ⇒ not `files`, since `**` reaches everything:
		// an ignore pattern is what is left.
		ignored: async (abs: string): Promise<boolean> =>
			(await ignoreProbe().calculateConfigForFile(path.join(abs, PROBE_FILE))) === undefined,
	};
}



/** A parsed component, as the index stores it and the pair loop reads it. */
type Component = {
	id: string;
	name: string;
	path: string;
	sourceFile: string;
	canonical: boolean;
	line: number;
	endLine: number;
	rawClasses?: string[];
	dom?: { tree?: unknown };
	framework?: { props?: string[]; events?: string[]; usages?: string[]; open?: boolean };
};

/** The files the index owns: exactly the files ESLint lints for this rule. */
const scopeEntries = async (o) => {
	const probe = await eslintProbeOf(o.root);

	return indexFiles({ cwd: o.root, probe, rule: RULE_ID });
};

/** ONE FILE → ITS COMPONENTS. Everything a stored fact and a live re-parse share. */
const parseFile = (abs, rel, o, canonicalNames, text?): Component[] => {
	if (text !== undefined) setLiveSource(abs, text, o);
	const canonical = inComponentsFolder(rel, o.componentsFolder);
	// The engine asks `names.has(tag)`: a set, never an array (an array answers no
	// tag at all and silently empties `usesCanonical`).
	const names = canonicalNames instanceof Set ? canonicalNames : new Set(canonicalNames);

	return parseComponents(abs, names, o).map((component): Component => {
		const built = buildCandidate(component, o);
		const line = built.line ?? 1;

		return { ...built, id: `${rel}#${line}`, path: rel, sourceFile: rel, canonical, line, endLine: built.endLine ?? line };
	});
};

/** The canonical names first: they let a file resolve `import`ed components. */
const canonicalNamesOf = (entries, o) => {
	const names = new Set<string>();
	for (const entry of entries) {
		if (!o.componentsFolder.some((folder) => entry.path.startsWith(folder))) continue;
		try {
			for (const component of parseComponents(path.join(o.root, entry.path), null, o)) names.add(component.name);
		} catch {
			// A file that does not parse contributes no names.
		}
	}

	return names;
};

/** The stored corpus, minus the file being re-parsed live. */
const corpusOf = (facts, skip = null) => {
	const entities = [];
	for (const fact of facts) if (fact.path !== skip) for (const entity of JSON.parse(fact.blob)) entities.push(entity);

	return { entities };
};

// THE BLOCKING KEYS: two components are compared only when they share one, so the
// pair list comes out of a join instead of a full cross product.

const tagsOf = (node, out) => {
	if (node === null || typeof node !== "object") return;
	const tag = Reflect.get(node, "tag");
	if (typeof tag === "string" && tag.length > 0) out.add(tag);
	const children = Reflect.get(node, "children");
	if (Array.isArray(children)) for (const child of children) tagsOf(child, out);
};

const featureKeysOf = (entity: Component): string[] => {
	const keys = new Set<string>([`name:${String(entity.name).toLowerCase()}`]);
	const tags = new Set<string>();
	tagsOf(entity.dom?.tree, tags);
	for (const tag of tags) keys.add(`tag:${tag}`);
	for (const token of entity.rawClasses ?? []) keys.add(`cls:${token}`);
	for (const prop of entity.framework?.props ?? []) keys.add(`prop:${prop}`);
	for (const event of entity.framework?.events ?? []) keys.add(`evt:${event}`);

	return [...keys];
};

/** `components_features` rows of a corpus: one row per (key, component). */
const featureRowsOf = (entities) => {
	const rows = [];
	for (const entity of entities) for (const key of new Set(featureKeysOf(entity))) rows.push({ key, entity: entity.id, count: 1 });

	return rows;
};

/** The rows grouped by the file that owns them: one `putFeatures` call per file. */
const featureRowsByPath = (entities) => {
	const owner = new Map(entities.map((entity) => [entity.id, entity.path]));
	const byPath = new Map();
	for (const row of featureRowsOf(entities)) {
		const rel = owner.get(row.entity);
		byPath.set(rel, [...(byPath.get(rel) ?? []), row]);
	}

	return byPath;
};

export type { Component };

export { canonicalNamesOf, corpusOf, featureKeysOf, featureRowsByPath, featureRowsOf, parseFile, scopeEntries };
export { indexFiles, type ScopeEntry };
