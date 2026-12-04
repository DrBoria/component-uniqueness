"use strict";

// THE OPTION SURFACE, AND NOTHING ELSE. The rule has one object option and every
// key here changes what it reports, where it reads, or where it writes. Anything
// that only existed for the deleted CLI (`rawHtml`, `parts`, `cache`, `registry`,
// `warmIndex`, …) is gone: a key that does not change a verdict does not exist.
//
// `SCHEMA` is built FROM `DEFAULTS` — one key, one form, one place. ESLint rejects
// an unknown key against this schema, so the two can never drift and there is no
// legacy spelling to fold: a key that is not in `DEFAULTS` is an error, not an
// alias.

import { SUPPORTED_FRAMEWORKS, SUPPORTED_STYLE_SYSTEMS } from "@md-code/component-uniqueness/constants";

// Which files the rule reads is NOT an option: the index is exactly what ESLint
// lints for the rule (`corpus.ts` → `scopeEntries`, over @md-code/utils/node/index-files),
// so the config that scopes the lint scopes the catalogue.

const DEFAULT_MEMORY_BUDGET = 512;

// The heap the build plans for, in MB, and how many files one transaction takes.
const DEFAULT_MEMORY = { budgetMb: DEFAULT_MEMORY_BUDGET, chunkFiles: 50 };

// Keys whose accepted values are a closed vocabulary: the schema carries the
// `enum`, and `resolveFramework` / `resolveStyleSystem` read the same constants.
const ENUMS = {
	framework: [...SUPPORTED_FRAMEWORKS],
	styleSystem: [...SUPPORTED_STYLE_SYSTEMS],
};

// The matcher's signal weights: one entry per signal in `SIGNAL_ORDER`.
const weights = {
	name: 0.1,
	structure: 0.4,
	styles: 0.15,
	behavior: 0.15,
	a11y: 0.1,
	framework: 0.1,
};

// `error` is a copy, `warn` is "worth a look"; both are confidences in [0, 1].
const thresholds = {
	error: 0.4,
	warn: 0.2,
};

const DEFAULTS = {
	// The canonical folders: a component inside one may only duplicate a component
	// in a HIGHER layer, so a package does not duplicate its own base.
	componentsFolder: [],
	framework: "react",
	styleSystem: "tailwind",
	tsconfig: null,
	weights,
	thresholds,
	// `false` — no page; a path — write the interactive page there, on build exit.
	// The page. OFF by default; a path in the config turns it on.
	overviewPath: false as string | false,
	memory: DEFAULT_MEMORY,
	// The heap fractions a run reports as it grows. The shared watchdog answers
	// which steps a measurement crossed; this list is the report's own policy.
	memoryWatchSteps: [0.7, 0.8, 0.9] as readonly number[],
	// How old a builder's heartbeat may get before a waiter treats the build as
	// dead and starts its own. Not a limit on the build: a dead pid is caught at
	// once, so this window only ages a heartbeat that stopped, and it must outlast
	// the longest silent phase (the compare over the whole corpus).
	builderLivenessMs: 1800000,
	// Progress lines on stderr while the build runs.
	progress: true,
};

type ComponentUniquenessOptions = Partial<typeof DEFAULTS>;

// One JSON-schema type per default value: the value IS the documentation. An
// object default (`memory`, `wait`, `weights`, `thresholds`) documents its own
// numeric fields; a closed vocabulary adds its `enum`.
const schemaOf = (value: unknown) => {
	if (value === null) return { type: ["string", "null"] };
	if (Array.isArray(value)) return { type: "array" };
	if (typeof value === "boolean") return { type: "boolean" };
	if (typeof value === "object") {
		const fields = Object.fromEntries(Object.entries(value).map(([key, field]) => [key, schemaOf(field)]));

		return { type: "object", properties: fields };
	}

	return { type: typeof value };
};

// A key whose accepted forms are wider than the form of its default: `overviewPath`
// is `false` (no page) or a path (write the page there), so the schema has to
// accept both spellings while the default stays the switch it is.
const WIDER_FORMS: Readonly<Record<string, readonly string[]>> = { overviewPath: ["boolean", "string"] };

const properties = Object.fromEntries(
	Object.entries(DEFAULTS).map(([key, value]) => [
		key,
		{
			...schemaOf(value),
			...(key in WIDER_FORMS ? { type: [...WIDER_FORMS[key]] } : {}),
			...(key in ENUMS ? { enum: ENUMS[key] } : {}),
		},
	]),
);

const SCHEMA = { type: "object", properties, additionalProperties: false };

export {
	DEFAULT_MEMORY,
	DEFAULT_MEMORY_BUDGET,
	DEFAULTS,
	SCHEMA,
	thresholds,
	weights,
};
export type { ComponentUniquenessOptions };
