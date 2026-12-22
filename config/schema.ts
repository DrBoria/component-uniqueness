"use strict";

// packages/component-uniqueness/config/schema.ts — the product's own identity, its
// option surface and the JSON Schema that ESLint validates (meta.schema, §1.4).
//
// CU is the component-uniqueness product: it compares a PAIR of components and
// gives a similarity score against a threshold. Its surface is the policy of the
// pair: the base weights of the five categories, the weights of the rules, the
// threshold and the evidence confidence — the numbers the document sets
// (§5 "Example 1 (CU + FA)", the "Config 1" column of the evidence table).
// No node-kind list lives here and no path/glob/extension list lives here (§1.3).

import { SCORING_VERSION } from "@md-code/utils/evidence/scoring";
import type { ConfidenceConf } from "@md-code/utils/evidence/scoring";
import type { Rule } from "eslint";
import type { NormalizedPieceSourceKind } from "@md-code/eslint-plugin/rule/types";

/** The namespace of the product under which records, postings and hashes live. */
export const CU_NAMESPACE = "cu";

/** The id of the product's rule inside the plugin. */
export const CU_RULE_ID = "component-uniqueness";

/** The five comparison categories of CU (§5 "Example 1", the evidence table). */
export const CU_CATEGORIES = ["structure", "styles", "framework", "a11y", "behavior"] as const;
export type CuCategory = (typeof CU_CATEGORIES)[number];

/** The policy of a pair: the base category weights, the rule weights, the one threshold the score is read against and the confidence. */
export interface CuPolicy {
	readonly weights: Readonly<Record<CuCategory, number>>;
	/** Rule name -> weight, used as both scoreWeight and evidenceWeight (§5.0); missing rules default to 1. */
	readonly ruleWeights: Readonly<Record<string, number>>;
	/** The score a pair has to reach to be a finding; a finding is always an error. */
	readonly threshold: number;
	readonly confidence: ConfidenceConf;
	/** Smallest partial duplicate in normal-form nodes (§6 item 11). */
	readonly minPartSize: number;
	/** Minimum Jaccard containment of the records' non-stop key sets for pair selection (§2.4). */
	readonly containmentThreshold: number;
}

/**
 * The default policy — the document's own numbers (§5 "Example 1 (CU + FA)"):
 * base weights styles 0.50, framework 0.30, structure 0.10, a11y 0.05,
 * behavior 0.05; threshold 0.55; ConfidenceConf
 * { alpha: 2, beta: 1, m: 2.0, penaltyExponent: 1.0, decay: 0.5 }.
 * The rule weights are the Example 1 policy (rule name -> weight, used as both
 * scoreWeight and evidenceWeight, §5.0); an unlisted rule defaults to 1 via the
 * `config.ruleWeights[rule] ?? 1` lookup in the decision-maker, and a run
 * overrides them through its options.
 */
export const CU_DEFAULT_POLICY: CuPolicy = {
	weights: { structure: 0.1, styles: 0.5, framework: 0.3, a11y: 0.05, behavior: 0.05 },
	ruleWeights: {
		dom_tag: 1.0,
		dom_tree_align: 2.0,
		css_numeric: 1.0,
		css_color: 1.2,
		css_keyword: 0.8,
		css_complex: 1.5,
		component_ref: 2.0,
		component_props: 1.0,
		landmark_heading: 1.0,
		button_type: 1.0,
		aria_attr: 1.5,
		event_handler: 1.5,
		prop_binding: 1.0,
	},
	threshold: 0.55,
	confidence: { alpha: 2, beta: 1, m: 2.0, penaltyExponent: 1.0, decay: 0.5 },
	minPartSize: 3,
	// Pair selection (Jaccard containment, §2.4): measured on the Jabberwock
	// corpus, the lowest engine-positive pair is 0.5319; the lowest pair a sheet
	// requires is `Duplicates/partials/structure` at 0.1333. 0.13 is the highest
	// hundredth below it: every positive stays, 12 837 of 77 432 loosest pairs
	// are selected (a containment-coefficient threshold that keeps the positives,
	// 0.27, would select 36 848 — the coefficient admits small records inside
	// large ones).
	containmentThreshold: 0.13,
};

/**
 * The key shapes of the index specification: the key families the document
 * names for the CU stream 2 (§2.4, §5 "Example 1", step 1) — the data the L2
 * layer is hashed over (§3.1). No node kind is listed: the `<name>` part of a
 * key comes from the parser's vocabulary through the parser itself (§1.3).
 */
export const CU_CONFIG_KEYS: readonly string[] = [
	"cu:dom:tag",
	"cu:styles:prop",
	"cu:styles:exact",
	"cu:fw:comp",
];

/**
 * The source kinds the CU tap reads (§2.6 "What the products read"): markup, the CSS
 * value and the class token. They live on function pieces (markup and Tailwind), styled
 * pieces (CSS declarations) and value pieces that carry JSX.
 */
export const CU_READS: readonly NormalizedPieceSourceKind[] = ["function", "styled", "value"];

/**
 * The config a product run carries (`NormalizerTap` / `SagaRulePlugin` generic
 * `TConfig`): the policy of the pair plus the run constants the layer hashes are
 * computed over (layers.ts, §3.1). The version numbers are the product's own —
 * they say which normalizer, which index specification, which matchers and
 * which policy the hashes were taken with.
 */
export interface CuConfig extends CuPolicy {
	readonly normalizeVersion: number;
	readonly framework: string;
	readonly capabilities: readonly string[];
	readonly indexSpecVersion: number;
	readonly dfEpoch: number;
	readonly matchVersion: number;
	readonly filters: readonly string[];
	readonly ignoredMembers: readonly string[];
	/** Path globs (§5 known duplicates): a pair of files on two DIFFERENT globs is a declared pair and the known-duplicates filter refuses it. */
	readonly knownDuplicates: readonly string[];
	/**
	 * Canonical reference folder(s), root-relative POSIX keys (§2.4 orientation):
	 * the canonical code a duplicate is measured against. Empty means CU compares
	 * every selected pair without a canonical reference.
	 */
	readonly componentsFolder: readonly string[];
	readonly policyVersion: number;
	readonly scoringVersion: number;
	/** Past how many component bodies the markup resolver stops unfolding (TreeLimits). */
	readonly unfoldDepth: number;
	/** The whole JSX tree budget of one record (nodes). */
	readonly treeNodes: number;
	/** Depth of the string-literal walk of a className/prop value. */
	readonly literalDepth: number;
	/** How many string literals the walk collects. */
	readonly literalCount: number;
}

/** The default run constants — the versions, the framework, the capabilities, the df epoch and the gates the four layer hashes are computed over (§3.1). */
export const CU_DEFAULT_CONFIG: Omit<CuConfig, keyof CuPolicy> = {
	// 6: every observation carries its place (§5.0): each tag element, node,
	// declaration and attribute fact now names the line it was written on, and a
	// `match`/`mismatch` without one is rejected by the match-blob codec — the
	// element lists feed the matchers with their lines.
	normalizeVersion: 6,
	framework: "react",
	capabilities: [],
	indexSpecVersion: 1,
	dfEpoch: 1,
	// 4: every scored observation carries the compared element's name(s) in
	// `correlationKey` (§5.0), so cached blobs from the previous match form are
	// stale and must be recomputed.
	matchVersion: 5,
	filters: [],
	ignoredMembers: [],
	knownDuplicates: [],
	componentsFolder: [],
	policyVersion: 1,
	scoringVersion: SCORING_VERSION,
	unfoldDepth: 12,
	treeNodes: 1500,
	literalDepth: 4,
	literalCount: 12,
};

/** The rule's option surface (meta.schema): the policy of the pair and the run constants a run may override. */
export interface CuOptions {
	readonly weights?: Partial<Record<CuCategory, number>>;
	readonly ruleWeights?: Readonly<Record<string, number>>;
	readonly threshold?: number;
	readonly confidence?: Partial<ConfidenceConf>;
	readonly normalizeVersion?: number;
	readonly framework?: string;
	readonly capabilities?: readonly string[];
	readonly indexSpecVersion?: number;
	readonly dfEpoch?: number;
	readonly matchVersion?: number;
	readonly filters?: readonly string[];
	readonly ignoredMembers?: readonly string[];
	readonly knownDuplicates?: readonly string[];
	readonly policyVersion?: number;
	readonly minPartSize?: number;
	readonly containmentThreshold?: number;
	readonly unfoldDepth?: number;
	readonly treeNodes?: number;
	readonly literalDepth?: number;
	readonly literalCount?: number;
	/** Canonical reference folder(s); resolved against the lint root. */
	readonly componentsFolder?: readonly string[];
	/** Explicit tsconfig(s) for this consumer: a path, a list of paths, or `null` (the nearest `tsconfig.json` upward is used). */
	readonly tsconfig?: string | readonly string[] | null;
	/** Output path of the atomic HTML report (default `<cacheDir>/report.html`); `false` disables the HTML report. */
	readonly reportHtmlPath?: string | false;
}

/** One match the matchers produce (§2.3): a matcher returns a match of a pair. */
export interface CuMatch {
	readonly category: string;
	readonly rule: string;
	readonly state: string;
	readonly x?: number;
	readonly correlationKey?: string;
}

/** The rule meta: the JSON Schema of the policy and the message definitions. */
export const CU_META: Rule.RuleMetaData = {
	type: "problem",
	docs: {
		description: "Find components that duplicate the canonical ones and report a similarity verdict.",
	},
	messages: {
		duplicate: "`{{app}}` repeats `{{canon}}` — score {{score}} ({{categories}}){{detail}}",
		groupOfDuplicates: "Group of duplicates:{{connections}}",
		duplicatedPart: "`{{app}}` repeats a block of `{{canon}}` — score {{score}} ({{categories}}){{detail}}",
	},
	schema: [
		{
			type: "object",
			properties: {
				weights: {
					type: "object",
					properties: Object.fromEntries(
						CU_CATEGORIES.map((category) => [category, { type: "number" }]),
					),
					additionalProperties: false,
				},
				ruleWeights: {
					type: "object",
					additionalProperties: { type: "number" },
				},
				threshold: { type: "number" },
				confidence: {
					type: "object",
					properties: {
						alpha: { type: "number" },
						beta: { type: "number" },
						m: { type: "number" },
						penaltyExponent: { type: "number" },
						decay: { type: "number" },
					},
					additionalProperties: false,
				},
				normalizeVersion: { type: "number" },
				framework: { type: "string" },
				capabilities: { type: "array", items: { type: "string" } },
				indexSpecVersion: { type: "number" },
				dfEpoch: { type: "number" },
				matchVersion: { type: "number" },
				filters: { type: "array", items: { type: "string" } },
				ignoredMembers: { type: "array", items: { type: "string" } },
				knownDuplicates: {
					type: "array",
					items: { type: "string" },
				},
				policyVersion: { type: "number" },
				minPartSize: { type: "number" },
				containmentThreshold: { type: "number" },
				unfoldDepth: { type: "number" },
				treeNodes: { type: "number" },
				literalDepth: { type: "number" },
				literalCount: { type: "number" },
				componentsFolder: { type: "array", items: { type: "string" } },
				tsconfig: {
					anyOf: [{ type: "string" }, { type: "null" }, { type: "array", items: { type: "string" } }],
				},
				reportHtmlPath: {
					anyOf: [{ type: "string" }, { type: "boolean", enum: [false] }],
				},
			},
			additionalProperties: false,
		},
	],
};
