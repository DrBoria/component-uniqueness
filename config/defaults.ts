"use strict";

// Every OPTION of the tool in one place: the evidence rubric, the rule's
// defaults, the schema built from them, and the two merges that read them. The
// calibrated numbers the verdict turns on are the rubric block below — this file
// wires them into the option surface.
//
// `SCHEMA` is built FROM `DEFAULTS` — one key, one form, one place. ESLint rejects
// an unknown key against this schema, so the two can never drift and there is no
// legacy spelling to fold: a key that is not in `DEFAULTS` is an error.

import { checkConfig } from "@md-code/utils/evidence/scoring";
import type { CategoryConf, ConfidenceConf, RuleWeights, ScoringConfig } from "@md-code/utils/evidence/scoring";

import {
	CATEGORY,
	RULE,
	SUPPORTED_FRAMEWORKS,
	SUPPORTED_STYLE_SYSTEMS,
	TOOL,
	VOCABULARY,
} from "@md-code/component-uniqueness/constants";

// ═══ 1. Run tunables (not options: no verdict depends on them) ═══════════════
const DEFAULT_MEMORY = Object.freeze({ budgetMb: 512, chunkFiles: 50 });
// The heap fractions a run reports as it grows.
const MEMORY_WATCH_STEPS = Object.freeze([0.7, 0.8, 0.9]) as readonly number[];
const DEFAULT_SEVERITY = 1;

// ═══ 2. The evidence rubric ═════════════════════════════════════════════════
// THE EVIDENCE RUBRIC: what agreement is worth, in the engine's own shapes.
// Kept beside the rule options but not inside them, so the six categories and
// their weights can be read (and overridden) without parsing the option schema.
//
// The engine (`@md-code/utils/evidence/scoring`) reads `{ categories,
// confidence, threshold }`; the block below is that object as DATA, and the one
// table that says which event is which rule.

/** One rule: what agreement counts (`scoreWeight`), and what volume (`evidenceWeight`). */
const rule = (scoreWeight: number, evidenceWeight: number = scoreWeight): RuleWeights =>
	Object.freeze({ scoreWeight, evidenceWeight });

/** One authored handler: the JSX attribute name, the rule it feeds and its weights. */
interface HandlerRule {
	readonly attribute: string;
	readonly rule: string;
	readonly scoreWeight: number;
	readonly evidenceWeight: number;
}

// The common handlers, as the owner's table states them. Any other `on*` falls
// to `behavior.otherHandler` (2/2).
const HANDLERS: readonly HandlerRule[] = Object.freeze([
	Object.freeze({ attribute: "onClick", rule: RULE.OnClick, scoreWeight: 4, evidenceWeight: 4 }),
	Object.freeze({ attribute: "onChange", rule: RULE.OnChange, scoreWeight: 4, evidenceWeight: 4 }),
	Object.freeze({ attribute: "onSubmit", rule: RULE.OnSubmit, scoreWeight: 3, evidenceWeight: 3 }),
	Object.freeze({ attribute: "onInput", rule: RULE.OnInput, scoreWeight: 3, evidenceWeight: 3 }),
	Object.freeze({ attribute: "onKeyDown", rule: RULE.OnKeyDown, scoreWeight: 3, evidenceWeight: 3 }),
	Object.freeze({ attribute: "onKeyUp", rule: RULE.OnKeyUp, scoreWeight: 2, evidenceWeight: 2 }),
	Object.freeze({ attribute: "onFocus", rule: RULE.OnFocus, scoreWeight: 2.5, evidenceWeight: 2.5 }),
	Object.freeze({ attribute: "onBlur", rule: RULE.OnBlur, scoreWeight: 2.5, evidenceWeight: 2.5 }),
	Object.freeze({ attribute: "onMouseEnter", rule: RULE.OnMouseEnter, scoreWeight: 2.5, evidenceWeight: 2.5 }),
	Object.freeze({ attribute: "onMouseLeave", rule: RULE.OnMouseLeave, scoreWeight: 2.5, evidenceWeight: 2.5 }),
]);

const OTHER_HANDLER: HandlerRule = Object.freeze({
	attribute: "*",
	rule: RULE.OtherHandler,
	scoreWeight: 2,
	evidenceWeight: 2,
});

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
const CATEGORIES: Record<string, CategoryConf> = Object.freeze({
	[CATEGORY.Structure]: Object.freeze({
		weight: 0.4,
		rules: Object.freeze({
			[RULE.ElementTag]: rule(4),
			[RULE.ElementText]: rule(4),
			[RULE.ElementCount]: rule(1, 2),
		}),
	}),
	[CATEGORY.Styles]: Object.freeze({
		weight: 0.15,
		rules: Object.freeze({
			[RULE.Offsets]: rule(2),
			[RULE.Layout]: rule(3),
			[RULE.Typography]: rule(2),
			[RULE.Colors]: rule(1),
			[RULE.Interaction]: rule(2),
		}),
	}),
	[CATEGORY.Behavior]: Object.freeze({ weight: 0.15, rules: Object.freeze(behaviorRules) }),
	[CATEGORY.Accessibility]: Object.freeze({
		weight: 0.1,
		rules: Object.freeze({
			[RULE.Role]: rule(4),
			[RULE.Name]: rule(4, 3),
			[RULE.State]: rule(3),
		}),
	}),
	[CATEGORY.Framework]: Object.freeze({
		weight: 0.1,
		rules: Object.freeze({
			[RULE.ChildComponent]: rule(4),
			[RULE.PassedProp]: rule(3),
			[RULE.AcceptedProp]: rule(3),
		}),
	}),
	[CATEGORY.Name]: Object.freeze({
		weight: 0.1,
		rules: Object.freeze({
			[RULE.Spelling]: rule(2),
			[RULE.Token]: rule(2),
			[RULE.FileBasename]: rule(3),
		}),
	}),
});

// How agreement turns into confidence: validity and volume, both stated here.
const CONFIDENCE: ConfidenceConf = Object.freeze({ alpha: 1, beta: 1, m: 5, penaltyExponent: 1, decay: 0.5 });

// The one provisional cut (`score = similarity × confidence`). Calibration is a
// later task; this is where the owner's examples separate.
const THRESHOLD = 0.41;

// A pair of DIFFERENT generic containers (`div` vs `section`) is a partial tag
// agreement of this weight; the same tag or a synonym is a full match.
const GENERIC_TAG_PARTIAL = 0.5;

// How many members make a group of duplicates: two components are an ordinary
// pair, never a group.
const GROUP_MIN_MEMBERS = 3;

/** The engine's own config: what `decide()` reads. */
const RUBRIC: ScoringConfig = Object.freeze({ categories: CATEGORIES, confidence: CONFIDENCE, threshold: THRESHOLD });

/** The rule's defaults: the whole option surface of the tool. */
const DEFAULTS = Object.freeze({
	// The six categories of the verdict, with their rule weights.
	categories: CATEGORIES,
	// How agreement becomes confidence.
	confidence: CONFIDENCE,
	// The one cut a score is compared against.
	decision: Object.freeze({ threshold: THRESHOLD }),
	// What a partial tag agreement is worth between two DIFFERENT generic
	// containers (`div` vs `section`); the same tag or a synonym is a full match.
	genericTagPartial: GENERIC_TAG_PARTIAL,
	// How many members make a group of duplicates.
	groupMinMembers: GROUP_MIN_MEMBERS,
	// The canonical folders, outermost first. Everything else is application code
	// that may duplicate them.
	componentsFolder: Object.freeze([]) as readonly string[],
	// Pairs of file globs whose duplication is known by construction.
	knownDuplicates: Object.freeze([]) as readonly string[],
	// The folder the tool keeps its index in, relative to the linted root (an
	// absolute path is taken as is): the tool's own cache folder by default.
	indexPath: `node_modules/.cache/md-code/${TOOL}`,
	// The file name the index database is written under inside `indexPath`.
	indexFile: "components.sqlite",
	// The file name the prebuilt overview bundle is read from inside the
	// package's own build folder (`report/user-report/build/bundle.ts`).
	bundleFile: "bundle.prebuilt.js",
	// Which parser and stylesheet resolve a component.
	framework: "react",
	styleSystem: "tailwind",
	// The tsconfig aliases are resolved through; `null` = ts-morph's default.
	tsconfig: null as string | null,
	// The page. OFF by default (no report unless a config names a path).
	overviewPath: false as string | false,
	// Report build progress on stderr.
	progress: true as boolean,
	// Peak memory the build plans for, and how many files one transaction parses.
	memory: DEFAULT_MEMORY,
	// How old a builder's heartbeat may get before a waiter treats the build as dead.
	builderLivenessMs: 1800000,
});

/** The shape of one rule's override: a partial of its two weights. */
type RuleOverride = Partial<{ scoreWeight: number; evidenceWeight: number }>;

/** The shape of one category's override: a partial weight and per-rule overrides. */
type CategoryOverride = Partial<{ weight: number; rules: Record<string, RuleOverride> }>;

/** A caller's options: every key optional, nested objects partial. */
type ComponentUniquenessOptions = Partial<{
	categories: Record<string, CategoryOverride>;
	confidence: Partial<{ alpha: number; beta: number; m: number; penaltyExponent: number; decay: number }>;
	decision: Partial<{ threshold: number }>;
	genericTagPartial: number;
	groupMinMembers: number;
	componentsFolder: readonly string[];
	knownDuplicates: readonly string[];
	indexPath: string;
	indexFile: string;
	bundleFile: string;
	framework: string;
	styleSystem: string;
	tsconfig: string | null;
	overviewPath: string | false | null;
	progress: boolean;
	memory: Partial<{ budgetMb: number; chunkFiles: number }>;
	builderLivenessMs: number;
}>;

// A JSON-Schema for one default. The value decides the shape: `null` means "path
// or nothing", an array means "list" (of what its items are), a number means
// "number". Every nested object forbids unknown keys.
const schemaOf = (value: unknown): Record<string, unknown> => {
	if (value === null) return { type: ["string", "null"] };
	if (Array.isArray(value)) {
		return { type: "array", items: value.length === 0 ? { type: "string" } : schemaOf(value[0]) };
	}
	switch (typeof value) {
		case "boolean":
			return { type: "boolean" };
		case "number":
			return { type: "number" };
		case "object": {
			const fields = Object.entries(value as Record<string, unknown>);
			const properties = Object.fromEntries(fields.map(([key, nested]) => [key, schemaOf(nested)]));

			return { type: "object", properties, additionalProperties: false };
		}
		default:
			return { type: typeof value };
	}
};

// Keys whose accepted forms are wider than the form of their default, and the
// keys whose values are a closed vocabulary.
const PATH_OR_SWITCH: ReadonlySet<string> = new Set(["overviewPath"]);
const ENUMS: Readonly<Record<string, readonly string[]>> = Object.freeze({
	framework: SUPPORTED_FRAMEWORKS,
	styleSystem: SUPPORTED_STYLE_SYSTEMS,
});

const properties = Object.fromEntries(
	Object.entries(DEFAULTS).map(([key, value]) => [
		key,
		{
			...schemaOf(value),
			...(PATH_OR_SWITCH.has(key) ? { type: ["boolean", "string"] } : {}),
			...(key in ENUMS ? { enum: ENUMS[key] } : {}),
		},
	]),
);

const SCHEMA = Object.freeze({ type: "object", properties, additionalProperties: false });

/** A plain object: the shape a caller writes an override with. */
const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const prototype: unknown = Object.getPrototypeOf(value);

	return prototype === Object.prototype || prototype === null;
};

/**
 * `override` merged over `base` key by key at EVERY depth: one rule weight or one
 * confidence number is enough to override, the rest of the nested object survives.
 * A non-object (an array included) replaces the base value, `undefined` is skipped.
 */
const mergeInto = (base: unknown, override: unknown): unknown => {
	if (!isPlainRecord(base) || !isPlainRecord(override)) return override === undefined ? base : override;
	const merged: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(override)) {
		if (value === undefined) continue;
		merged[key] = isPlainRecord(value) ? mergeInto(base[key], value) : value;
	}

	return merged;
};

/** Merge a caller's options over the defaults (a key left `undefined` is a default). */
const optionsOf = (input: ComponentUniquenessOptions | null | undefined): typeof DEFAULTS =>
	Object.freeze(mergeInto(DEFAULTS, input ?? {}) as typeof DEFAULTS);

/**
 * The validated engine config for a set of rule options. The vocabulary is the
 * one from `constants.ts`, so an unknown category or rule id is a config error
 * instead of a silently ignored weight.
 */
const scoringOf = (input: ComponentUniquenessOptions | null | undefined): ScoringConfig => {
	const options = optionsOf(input);

	return checkConfig(
		{ categories: options.categories, confidence: options.confidence, threshold: options.decision.threshold },
		VOCABULARY,
	);
};

export {
	CATEGORIES,
	CONFIDENCE,
	DEFAULT_MEMORY,
	// The row the index stores for a finding; the ESLint config owns the
	// severity a reader sees, and the descriptor never carries a number.
	DEFAULT_SEVERITY,
	DEFAULTS,
	GENERIC_TAG_PARTIAL,
	GROUP_MIN_MEMBERS,
	HANDLERS,
	MEMORY_WATCH_STEPS,
	OTHER_HANDLER,
	RUBRIC,
	SCHEMA,
	THRESHOLD,
	handlerRuleOf,
	optionsOf,
	scoringOf,
};
export type { CategoryOverride, ComponentUniquenessOptions, HandlerRule, RuleOverride };
