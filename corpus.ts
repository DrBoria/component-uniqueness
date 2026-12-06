"use strict";

// THE CORPUS: what the index stores and the editor re-reads. One file parsed into
// components, and the blocking keys that make a comparison possible without a
// full cross product. Both the worker (whole project) and the rule (one live
// file, against the stored corpus) go through these functions.
//
// WHICH files the index owns is ESLint's answer, not an option of this tool: the
// scope lives in `scope/` and the worker calls it once per build. Nothing here
// walks the project, names an extension or names an ignored folder.
//
// PATHS ARE POSIX AND ROOT-RELATIVE. The manifest compares paths as strings, so a
// file list from Windows must spell a nested file `sub/d.ts`, not `sub\d.ts`.

import * as path from "node:path";

import { inComponentsFolder } from "@md-code/component-uniqueness/config/paths";
import { buildCandidate } from "@md-code/component-uniqueness/normalize/candidate";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalize/candidate";
import { parseComponents, setLiveSource } from "@md-code/component-uniqueness/playgrounds/framework";

/** A parsed component, as the index stores it and the pair loop reads it. */
type Component = ComponentRecord & {
	id: string;
	canonical: boolean;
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

export { canonicalNamesOf, corpusOf, featureKeysOf, featureRowsByPath, featureRowsOf, parseFile };
