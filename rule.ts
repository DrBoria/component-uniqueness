"use strict";

// THE RULE. The shared shell (`@md-code/eslint-plugin`) owns everything an
// index-backed rule does alike — the failure handler, the lint root, the
// CLI-or-editor branch, the notices of an index that is not ready; this file
// only hands it what is this rule's own. Building the index is `ensure`'s job
// and it happens once per process.
//
// The rule resolves its options ONCE per process (`index/options`): the worker
// receives THAT resolved object and never re-defaults it.

import { createRule } from "@md-code/eslint-plugin/rule";
import type { DatabaseSync } from "node:sqlite";

import { DEFAULTS, SCHEMA } from "@md-code/component-uniqueness/config/defaults";
import type { ComponentUniquenessOptions } from "@md-code/component-uniqueness/config/defaults";
import { PLUGIN, STATE, TOOL } from "@md-code/component-uniqueness/constants";
import { resolveOptions } from "@md-code/component-uniqueness/index/options";
import type { Options } from "@md-code/component-uniqueness/index/options";
import { ensure, findingsFor, findingsLive } from "@md-code/component-uniqueness/index/workflow";

// ONE resolution per process: the same raw options yield the same resolved object.
let cachedKey = "";
let cachedOptions: Options | null = null;

const optionsFor = (raw: unknown, root: string): Options => {
	const key = `${root}\u0000${JSON.stringify(raw ?? {})}`;
	if (cachedOptions === null || cachedKey !== key) {
		const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as ComponentUniquenessOptions) : {};
		cachedOptions = resolveOptions({ ...given, root });
		cachedKey = key;
	}

	return cachedOptions;
};

const rule = createRule({
	tool: TOOL,
	description:
		"Component-uniqueness: an application component that duplicates a canonical component from the shared folders.",
	schema: [SCHEMA],
	defaultOptions: [DEFAULTS],
	// One message id per KIND: the verdict's geometry, never its loudness.
	messages: {
		duplicate: "{{reason}}",
		duplicatedPart: "{{reason}}",
		groupOfDuplicates: "{{reason}}",
	},
	states: { ready: STATE.Ready, building: STATE.Building, failed: STATE.Failed },
	// The options, resolved once per process: the worker receives that same object.
	resolve: optionsFor,
	ensure,
	// The shell's `ensure` answers with its own `Outcome`, whose `db` it types as
	// `unknown`: it is the index handle `ensure` opened, so the cast says so again.
	findingsFor: (_options, db, rel) => findingsFor(db as DatabaseSync, rel),
	findingsLive: (options, db, rel, text) => findingsLive(options, db as DatabaseSync, rel, text),
});

const rules = { [TOOL]: rule };

const plugin = {
	meta: { name: PLUGIN },
	rules,
};

export { plugin, rule, rules };
export type { ComponentUniquenessOptions };
