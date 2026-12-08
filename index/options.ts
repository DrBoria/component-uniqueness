"use strict";

// ── THE OPTIONS, RESOLVED ONCE PER PROCESS ──────────────────────────────────
//
// `resolveOptions` turns the rule's raw options into the plain object both the
// rule and the worker read. It runs ONCE: the resolved object travels over the
// thread channel as JSON and the worker only CHECKS its shape
// (`optionsFromJson`). Resolving a second time would be a silent reset — the
// resolved object carries `scoring`, not `categories`, so a second `optionsOf`
// would see no override at all and hand back the defaults.

import * as path from "node:path";

import { checkConfig } from "@md-code/utils/evidence/scoring";
import type { ScoringConfig } from "@md-code/utils/evidence/scoring";
import type { ImportAlias } from "@md-code/utils/import-graph";
import { canonicalRoot } from "@md-code/utils/fs";

import { DEFAULT_MEMORY, DEFAULTS, optionsOf, scoringOf } from "@md-code/component-uniqueness/config/defaults";
import type { ComponentUniquenessOptions } from "@md-code/component-uniqueness/config/defaults";
import { normalizeFolders, resolveFramework, resolveStyleSystem } from "@md-code/component-uniqueness/config/paths";
import { VOCABULARY } from "@md-code/component-uniqueness/constants";
import type { VerdictConfig } from "@md-code/component-uniqueness/decision-maker";

/** What the rule hands in: its options, plus the directory the run started in. */
type Input = ComponentUniquenessOptions & { root?: string };

/** The resolved options: plain JSON data, the same in the rule and in the worker. */
type Options = {
	readonly root: string;
	readonly componentsFolder: readonly string[];
	readonly knownDuplicates: readonly string[];
	readonly framework: string;
	readonly styleSystem: string;
	readonly tsconfig: string | null;
	readonly aliases: readonly ImportAlias[];
	readonly scoring: ScoringConfig;
	readonly genericTagPartial: number;
	readonly groupMinMembers: number;
	readonly indexPath: string;
	readonly indexFile: string;
	readonly indexDir: string;
	readonly dbFile: string;
	readonly overview: string | false;
	readonly memory: Readonly<{ budgetMb: number; chunkFiles: number }>;
	readonly progress: boolean;
	readonly profile: boolean;
	readonly builderLivenessMs: number;
};

/** A JSON object: what `JSON.parse` hands back for one. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is readonly string[] =>
	Array.isArray(value) && value.every((entry: unknown) => typeof entry === "string");

/** `aliases`: a list of `{ name, location }` pairs. */
const isAliasArray = (value: unknown): value is readonly ImportAlias[] =>
	Array.isArray(value) && value.every((entry: unknown) => isRecord(entry) && typeof entry.name === "string" && typeof entry.location === "string");

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Every field `resolveOptions` writes, checked — a missing one is a broken channel. */
const isOptions = (value: unknown): value is Options => {
	if (!isRecord(value)) return false;
	const memory = value.memory;

	return (
		typeof value.root === "string" &&
		isStringArray(value.componentsFolder) &&
		isStringArray(value.knownDuplicates) &&
		typeof value.framework === "string" &&
		typeof value.styleSystem === "string" &&
		(value.tsconfig === null || typeof value.tsconfig === "string") &&
		isAliasArray(value.aliases) &&
		isRecord(value.scoring) &&
		isNumber(value.genericTagPartial) &&
		isNumber(value.groupMinMembers) &&
		typeof value.indexPath === "string" &&
		typeof value.indexFile === "string" &&
		typeof value.indexDir === "string" &&
		typeof value.dbFile === "string" &&
		(value.overview === false || typeof value.overview === "string") &&
		isRecord(memory) &&
		isNumber(memory.budgetMb) &&
		isNumber(memory.chunkFiles) &&
		typeof value.progress === "boolean" &&
		typeof value.profile === "boolean" &&
		isNumber(value.builderLivenessMs)
	);
};

/**
 * The options the worker was handed, checked and validated — never re-defaulted.
 * The engine config is re-checked so a malformed object fails loudly here instead
 * of scoring with nonsense; no default is applied to any field.
 */
const optionsFromJson = (data: unknown): Options => {
	if (!isOptions(data)) throw new Error("options: the resolved object is malformed");
	const scoring = checkConfig(data.scoring, VOCABULARY);

	return { ...data, scoring: Object.freeze(scoring) };
};

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

const overviewOf = (value: unknown, root: string): string | false => {
	if (value === false || value === null || value === undefined || value === "") return false;

	return path.resolve(root, String(value));
};

/** From the rule's raw options to the resolved object: defaults merged, paths absolute. */
const buildOptions = (given: Input): Options => {
	const root = canonicalRoot(String(given.root ?? process.cwd()));
	const options = optionsOf(given);
	const indexPath = path.resolve(root, String(options.indexPath));
	const indexFile = String(options.indexFile);
	const memory = options.memory ?? DEFAULT_MEMORY;
	const scoring = scoringOf(options);

	return {
		root,
		componentsFolder: normalizeFolders(strings(options.componentsFolder), root),
		knownDuplicates: Array.isArray(options.knownDuplicates) ? options.knownDuplicates.map(String) : [],
		framework: resolveFramework(options.framework),
		styleSystem: resolveStyleSystem(options.styleSystem),
		tsconfig: options.tsconfig ? path.resolve(root, String(options.tsconfig)) : null,
		// Kept as written: a location is spelled against the root, and one outside it (`../core`) stays relative too.
		aliases: Array.isArray(options.aliases) ? options.aliases.map((alias) => ({ name: String(alias.name).trim(), location: String(alias.location).trim() })) : [],
		// THE ENGINE'S CONFIG: validated against the vocabulary, so an unknown
		// category or rule id is a config error instead of a silently ignored weight.
		scoring,
		genericTagPartial: Number(options.genericTagPartial ?? DEFAULTS.genericTagPartial),
		groupMinMembers: Math.max(2, Number(options.groupMinMembers ?? DEFAULTS.groupMinMembers)),
		indexPath,
		indexFile,
		indexDir: indexPath,
		dbFile: path.join(indexPath, indexFile),
		overview: overviewOf(options.overviewPath, root),
		memory: {
			budgetMb: Number(memory.budgetMb ?? DEFAULT_MEMORY.budgetMb),
			chunkFiles: Math.max(1, Number(memory.chunkFiles ?? DEFAULT_MEMORY.chunkFiles)),
		},
		progress: options.progress !== false,
		profile: false,
		builderLivenessMs: Math.max(1, Number(options.builderLivenessMs ?? DEFAULTS.builderLivenessMs)),
	};
};

/**
 * The rule's options, resolved once: the rule reads this and the worker receives
 * it as is. Handed an object that is ALREADY resolved (the rule's own output, or
 * its JSON round trip) it checks and returns it unchanged — resolving twice can
 * never quietly swap the caller's threshold back to the default.
 */
const resolveOptions = (input: Input | Options | null | undefined): Options =>
	isOptions(input) ? optionsFromJson(input) : buildOptions(input ?? {});

/** The verdict's knobs, drawn from the resolved options: one object, both sides. */
const verdictConfigOf = (o: Options): VerdictConfig => ({
	scoring: o.scoring,
	genericTagPartial: o.genericTagPartial,
});

export { optionsFromJson, resolveOptions, verdictConfigOf };
export type { Input, Options };
