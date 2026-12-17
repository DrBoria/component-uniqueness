"use strict";

// THE RULE DECLARATION — how this product plugs into the shared controller.
//
// The controller (`@md-code/eslint-plugin/rule`) owns the run: ESLint's file
// list, the scope, the index, the normalizer call, and the save. This file
// owns WHAT the run is — the product's identity, its option surface, the
// hooks (`files` / `normalizer`) no batch has cut into the plugin yet — and
// hands them to `createSharedRule`. The workflow lives in `rules/workflow.ts`.
//
// The workflow is the one order THE LAW states: normalize → filter (ALL
// rejection happens here) → match → decision-maker → report.

import { createSharedRule } from "@md-code/eslint-plugin/rule";
import type { Uncut } from "@md-code/eslint-plugin/rule";
import type { ProductRulePlugin } from "@md-code/eslint-plugin/rule/types";
import { configSchema } from "@md-code/eslint-plugin/config";
import type { RuleReport } from "@md-code/eslint-plugin/report/cli";
import { canonFiles } from "@md-code/eslint-plugin/index/worker";

import { DEFAULTS, normalizationOf, OPTIONS } from "@md-code/component-uniqueness/config/defaults";
import { normalizeFolders } from "@md-code/component-uniqueness/config/paths";
import { NORMALIZER_ID, NORMALIZER_VERSION, PLUGIN, RULE_ID, TOOL } from "@md-code/component-uniqueness/constants";
import { normalizeWith } from "@md-code/component-uniqueness/normalizer/extract";
import { workflow } from "./workflow";

/** What the product declares to the shared rule: the schema ESLint validates.
 * The pure normalizer's limits come from this file's `DEFAULTS`, through the
 * closure — never a literal, never a third argument. */
const descriptor: ProductRulePlugin = {
	config: { schema: configSchema(DEFAULTS, OPTIONS) },
	normalizers: [{ id: NORMALIZER_ID, version: NORMALIZER_VERSION, normalize: normalizeWith(normalizationOf(DEFAULTS)) }],
};

/** What ESLint reads from the rule: its id, its sentence, its message texts. */
const META = {
	id: RULE_ID,
	description: "Component-uniqueness: an application component that duplicates a canonical component — structure, styles, behavior, accessibility, framework and name.",
	messages: {
		duplicate: "{{reason}}",
		duplicatedPart: "{{reason}}",
		groupOfDuplicates: "{{reason}}",
	},
};

/** The hooks of the product no batch has cut into the plugin yet. */
const uncut: Uncut<typeof DEFAULTS, RuleReport> = {
	defaults: DEFAULTS,

	/**
	 * The files the rule indexes besides the ones ESLint lints under the root:
	 * the configured component folders, each listed through ESLint's own answer
	 * anchored on the folder. The controller's pass stats each one and keeps its
	 * normalized data on the same terms as a linted file.
	 */
	files: ({ root, config }): readonly string[] => {
		const folders = normalizeFolders(config.componentsFolder, root);
		const files: string[] = [];
		for (const folder of folders) files.push(...canonFiles({ root, folder, ruleId: RULE_ID }));

		return files;
	},

	workflow,
};

/** The one rule of this product. */
const rule = createSharedRule(descriptor, META, uncut);

/** The rule map: the shape an ESLint plugin exports. */
const rules = { [TOOL]: rule };

/** The ESLint plugin object: what a config spreads into `plugins`. */
const plugin = { rules };

export { PLUGIN, plugin, rule, rules };
