"use strict";

// cu's OPTIONS: the base keys every md-code rule extends (from
// `@md-code/eslint-plugin/config`) and this rule's own keys, the evidence rubric
// those keys carry, one sentence per own key, and the derivation the rule and
// the decision maker read. NOTHING here validates, merges or freezes an option:
// the shared Value Object resolves raw options once, and `DEFAULTS` is the data
// it merges them over.

import { checkConfig } from "@md-code/utils/evidence/scoring";
import type { CategoryConf, ConfidenceConf, RuleWeights, ScoringConfig } from "@md-code/utils/evidence/scoring";
import type { ImportAlias } from "@md-code/utils/fs/aliases";

import { baseConfig } from "@md-code/eslint-plugin/config";
import type { MemoryBudget, OptionExtras, WorkerCounts } from "@md-code/eslint-plugin/config";
import {
	CATEGORY,
	RULE,
	SUPPORTED_FRAMEWORKS,
	SUPPORTED_STYLE_SYSTEMS,
	VOCABULARY,
} from "@md-code/component-uniqueness/constants";

// ═══ 1. Run tunables (not options: no verdict depends on them) ═══════════════
const DEFAULT_SEVERITY = 1;

// The memory budget is the base key's own default, named here for the report.
const DEFAULT_MEMORY = baseConfig.memory;

// The heap fractions a run reports as it grows.
const MEMORY_WATCH_STEPS = [0.7, 0.8, 0.9] as readonly number[];

// ═══ 2. The evidence rubric ═════════════════════════════════════════════════
// THE EVIDENCE RUBRIC: what agreement is worth, in the engine's own shapes.
// Kept beside the rule options but not inside them, so the six categories and
// their weights can be read (and overridden) without parsing the option schema.
//
// The engine (`@md-code/utils/evidence/scoring`) reads `{ categories,
// confidence, threshold }`; the block below is that object as DATA, and the one
// table that says which event is which rule.

/** One rule: what agreement counts (`scoreWeight`), and what volume (`evidenceWeight`). */
const rule = (scoreWeight: number, evidenceWeight: number = scoreWeight): RuleWeights => ({ scoreWeight, evidenceWeight });

/** One authored handler: the JSX attribute name, the rule it feeds and its weights. */
interface HandlerRule {
	readonly attribute: string;
	readonly rule: string;
	readonly scoreWeight: number;
	readonly evidenceWeight: number;
}

// The common handlers, as the owner's table states them. Any other `on*` falls
// to `behavior.otherHandler` (2/2).
const HANDLERS: readonly HandlerRule[] = [
	{ attribute: "onClick", rule: RULE.OnClick, scoreWeight: 4, evidenceWeight: 4 },
	{ attribute: "onChange", rule: RULE.OnChange, scoreWeight: 4, evidenceWeight: 4 },
	{ attribute: "onSubmit", rule: RULE.OnSubmit, scoreWeight: 3, evidenceWeight: 3 },
	{ attribute: "onInput", rule: RULE.OnInput, scoreWeight: 3, evidenceWeight: 3 },
	{ attribute: "onKeyDown", rule: RULE.OnKeyDown, scoreWeight: 3, evidenceWeight: 3 },
	{ attribute: "onKeyUp", rule: RULE.OnKeyUp, scoreWeight: 2, evidenceWeight: 2 },
	{ attribute: "onFocus", rule: RULE.OnFocus, scoreWeight: 2.5, evidenceWeight: 2.5 },
	{ attribute: "onBlur", rule: RULE.OnBlur, scoreWeight: 2.5, evidenceWeight: 2.5 },
	{ attribute: "onMouseEnter", rule: RULE.OnMouseEnter, scoreWeight: 2.5, evidenceWeight: 2.5 },
	{ attribute: "onMouseLeave", rule: RULE.OnMouseLeave, scoreWeight: 2.5, evidenceWeight: 2.5 },
];

const OTHER_HANDLER: HandlerRule = {
	attribute: "*",
	rule: RULE.OtherHandler,
	scoreWeight: 2,
	evidenceWeight: 2,
};

/** The rule one authored handler feeds; an unknown `on*` is `behavior.otherHandler`. */
const handlerRuleOf = (attribute: string): HandlerRule => {
	const lowered = attribute.toLowerCase();

	return HANDLERS.find((handler) => handler.attribute.toLowerCase() === lowered) ?? OTHER_HANDLER;
};

const behaviorRules: Record<string, RuleWeights> = {
	...Object.fromEntries(HANDLERS.map((handler) => [handler.rule, rule(handler.scoreWeight, handler.evidenceWeight)])),
	[OTHER_HANDLER.rule]: rule(OTHER_HANDLER.scoreWeight, OTHER_HANDLER.evidenceWeight),
	[RULE.InteractiveTag]: rule(1),
};

// ── The six categories, rule by rule ───────────────────────────────────────
// The owner's weights, verbatim: structure 0.40, styles 0.15, behavior 0.15,
// accessibility 0.10, framework 0.10, name 0.10.
const CATEGORIES: Record<string, CategoryConf> = {
	[CATEGORY.Structure]: {
		weight: 0.4,
		rules: {
			[RULE.ElementTag]: rule(4),
			[RULE.ElementText]: rule(4),
			[RULE.ElementCount]: rule(1, 2),
		},
	},
	[CATEGORY.Styles]: {
		weight: 0.15,
		rules: {
			[RULE.Offsets]: rule(2),
			[RULE.Layout]: rule(3),
			[RULE.Typography]: rule(2),
			[RULE.Colors]: rule(1),
			[RULE.Interaction]: rule(2),
		},
	},
	[CATEGORY.Behavior]: { weight: 0.15, rules: behaviorRules },
	[CATEGORY.Accessibility]: {
		weight: 0.1,
		rules: {
			[RULE.Role]: rule(4),
			[RULE.Name]: rule(4, 3),
			[RULE.State]: rule(3),
		},
	},
	[CATEGORY.Framework]: {
		weight: 0.1,
		rules: {
			[RULE.ChildComponent]: rule(4),
			[RULE.PassedProp]: rule(3),
			[RULE.AcceptedProp]: rule(3),
		},
	},
	[CATEGORY.Name]: {
		weight: 0.1,
		rules: {
			[RULE.Spelling]: rule(2),
			[RULE.Token]: rule(2),
			[RULE.FileBasename]: rule(3),
		},
	},
};

// How agreement turns into confidence: validity and volume, both stated here.
const CONFIDENCE: ConfidenceConf = { alpha: 1, beta: 1, m: 5, penaltyExponent: 1, decay: 0.5 };

// The one provisional cut (`score = similarity × confidence`). Calibration is a
// later task; this is where the owner's examples separate.
const THRESHOLD = 0.41;

// A pair of DIFFERENT generic containers (`div` vs `section`) is a partial tag
// agreement of this weight; the same tag or a synonym is a full match.
const GENERIC_TAG_PARTIAL = 0.5;

// How many members make a group of duplicates: two components are an ordinary
// pair, never a group.
const GROUP_MIN_MEMBERS = 3;

// ═══ 2b. The normalization limits (§5.4: a form is DATA) ════════════════════
// What one component form may carry, so a deeply-nested JSX tree or an endless
// string-literal chain cannot grow the form without end. The closure in
// `rules/index.ts` builds these from `DEFAULTS`; the pure pass never holds a
// literal.
const DEFAULT_UNFOLD_DEPTH = 12;
const DEFAULT_TREE_NODES = 1500;
const DEFAULT_MIN_PART_NODES = 3;
const DEFAULT_MAX_PART_NODES = 60;
const DEFAULT_LITERAL_DEPTH = 4;
const DEFAULT_LITERAL_COUNT = 12;

/** The engine's own config: what `decide()` reads. */
const RUBRIC: ScoringConfig = { categories: CATEGORIES, confidence: CONFIDENCE, threshold: THRESHOLD };

/** The rule's defaults: the shared base every rule extends, plus this rule's own keys. */
const DEFAULTS = {
	// The shared keys: the files a rule names, the project's aliases and tsconfig,
	// the overview page, the concurrency and the memory budget.
	...baseConfig,
	// The six categories of the verdict, with their rule weights.
	categories: CATEGORIES,
	// How agreement becomes confidence.
	confidence: CONFIDENCE,
	// The one cut a score is compared against.
	decision: { threshold: THRESHOLD },
	// What a partial tag agreement is worth between two DIFFERENT generic
	// containers (`div` vs `section`); the same tag or a synonym is a full match.
	genericTagPartial: GENERIC_TAG_PARTIAL,
	// How many members make a group of duplicates.
	groupMinMembers: GROUP_MIN_MEMBERS,
	// §5.4: the limits one component form may carry.
	normalization: {
		unfoldDepth: DEFAULT_UNFOLD_DEPTH,
		treeNodes: DEFAULT_TREE_NODES,
		minPartNodes: DEFAULT_MIN_PART_NODES,
		maxPartNodes: DEFAULT_MAX_PART_NODES,
		literalDepth: DEFAULT_LITERAL_DEPTH,
		literalCount: DEFAULT_LITERAL_COUNT,
	},
	// The canonical folders, outermost first. Everything else is application code
	// that may duplicate them.
	componentsFolder: [] as readonly string[],
	// Pairs of file globs whose duplication is known by construction.
	knownDuplicates: [] as readonly string[],
	// The file name the prebuilt overview bundle is read from inside the
	// package's own build folder (`report/user-report/build/bundle.ts`).
	bundleFile: "bundle.prebuilt.js",
	// Which parser and stylesheet resolve a component.
	framework: "react",
	styleSystem: "tailwind",
	// How old a builder's heartbeat may get before a waiter treats the build as dead.
	builderLivenessMs: 1800000,
	// The report's own views of the rubric; the options a caller may override.
	weights: {} as Readonly<Record<string, number>>,
	threshold: 0,
	// Report build progress on stderr.
	progress: true,
};

/** The shape of one rule's override: a partial of its two weights. */
type RuleOverride = Partial<{ scoreWeight: number; evidenceWeight: number }>;

/** The shape of one category's override: a partial weight and per-rule overrides. */
type CategoryOverride = Partial<{ weight: number; rules: Record<string, RuleOverride> }>;

/** One normalization limit a caller may override (§5.4 form size). */
type NormalizationLimits = Partial<{
	unfoldDepth: number;
	treeNodes: number;
	minPartNodes: number;
	maxPartNodes: number;
	literalDepth: number;
	literalCount: number;
}>;

/** A caller's options: every key optional, nested objects partial. */
type ComponentUniquenessOptions = Partial<{
	files: readonly string[];
	categories: Record<string, CategoryOverride>;
	confidence: Partial<{ alpha: number; beta: number; m: number; penaltyExponent: number; decay: number }>;
	decision: Partial<{ threshold: number }>;
	genericTagPartial: number;
	groupMinMembers: number;
	normalization: NormalizationLimits;
	componentsFolder: readonly string[];
	knownDuplicates: readonly string[];
	bundleFile: string;
	framework: string;
	styleSystem: string;
	tsconfig: string | null | readonly string[];
	aliases: readonly ImportAlias[];
	overviewPath: string | false | null;
	progress: boolean;
	concurrency: Partial<WorkerCounts>;
	memory: Partial<MemoryBudget>;
	weights: Readonly<Record<string, number>>;
	threshold: number;
	builderLivenessMs: number;
}>;

/** The merged option tree: every field present, the caller's values on top. */
type MergedOptions = typeof DEFAULTS;

// ═══ 3. What the shared schema builder needs from cu ════════════════════════
// `weights` is an open map of numbers; `framework` and `styleSystem` are closed
// vocabularies. Every own key has a sentence, which is what an unknown key's
// error dictionary prints.
const OPTIONS: OptionExtras = {
	shapes: {
		weights: { type: "object", additionalProperties: { type: "number" } },
	},
	enums: {
		framework: SUPPORTED_FRAMEWORKS,
		styleSystem: SUPPORTED_STYLE_SYSTEMS,
	},
	descriptions: {
		categories: "The evidence categories and the weight of every rule in them.",
		confidence: "How raw agreement turns into a confidence number.",
		decision: "The decision thresholds.",
		"decision.threshold": "The score a pair must reach before the rule reports it.",
		genericTagPartial: "What a partial tag agreement is worth between two different generic containers.",
		groupMinMembers: "How many members make a group of duplicates.",
		normalization: "The limits one component form may carry (§5.4: a form is data).",
		"normalization.unfoldDepth": "How deep a body is unfolded before it stops.",
		"normalization.treeNodes": "The whole JSX tree budget; beyond it the subtree collapses to null.",
		"normalization.minPartNodes": "What a nested JSX block must contain to be a part.",
		"normalization.maxPartNodes": "What a nested JSX block may contain to stay a part.",
		"normalization.literalDepth": "How deep a template-literal fragment's literals are read.",
		"normalization.literalCount": "How many string literals one fragment records.",
		componentsFolder: "Canonical component folders, outermost first.",
		knownDuplicates: "File globs whose duplication is known by construction.",
		bundleFile: "The file name of the prebuilt overview bundle.",
		framework: "Which framework's syntax resolves a component.",
		styleSystem: "Which stylesheet system resolves a component.",
		builderLivenessMs: "How old a builder's heartbeat may get before a waiter treats the build as dead.",
		weights: "What agreement is worth, category by category.",
		threshold: "The score a pair must reach before the rule reports it.",
		progress: "Whether a cold run writes its progress line.",
	},
};

// ═══ 4. The rubric's derivation ═════════════════════════════════════════════
/** The validated engine config for a resolved set of rule options. */
const scoringOf = (options: MergedOptions): ScoringConfig =>
	checkConfig({ categories: options.categories, confidence: options.confidence, threshold: options.decision.threshold }, VOCABULARY);

/** The normalization limits the products' value trees read, from the merged options. */
const normalizationOf = (options: MergedOptions): Readonly<{
	unfoldDepth: number;
	treeNodes: number;
	minPartNodes: number;
	maxPartNodes: number;
	literalDepth: number;
	literalCount: number;
}> => ({
	unfoldDepth: options.normalization.unfoldDepth,
	treeNodes: options.normalization.treeNodes,
	minPartNodes: options.normalization.minPartNodes,
	maxPartNodes: options.normalization.maxPartNodes,
	literalDepth: options.normalization.literalDepth,
	literalCount: options.normalization.literalCount,
});

export {
	CATEGORIES,
	CONFIDENCE,
	DEFAULT_MEMORY,
	// The row the index stores for a match; the ESLint config owns the
	// severity a reader sees, and the descriptor never carries a number.
	DEFAULT_SEVERITY,
	DEFAULTS,
	GENERIC_TAG_PARTIAL,
	GROUP_MIN_MEMBERS,
	HANDLERS,
	MEMORY_WATCH_STEPS,
	OPTIONS,
	OTHER_HANDLER,
	RUBRIC,
	THRESHOLD,
	handlerRuleOf,
	normalizationOf,
	scoringOf,
};
export type { CategoryOverride, ComponentUniquenessOptions, HandlerRule, MergedOptions, NormalizationLimits, RuleOverride };
