"use strict";

// The ONE vocabulary of the component report. Every word the tool says — a
// signal name, a verdict, a repair verb — is written here once and read back by
// the terminal report, the HTML page and the log, so "structure 0.80" in a
// message and the blue bar in the picture are the same thing. The engine
// (matcher, decision-maker) keeps its own numeric knobs; this file is only WORDS.

// The tool's own name and the ESLint plugin namespace it is published under. Both
// are words, not knobs: they are the prefix of every artifact and every rule id.
const TOOL = "component-uniqueness";
const PLUGIN = "md-code-components";

// ═══ 1. The five comparison signals ═════════════════════════════════════════
// Components are compared by their DOM structure + CSS, their behaviour (events),
// their accessibility profile, their framework profile (props / child components)
// and their name. Unlike entities, `name` IS a signal here: the engine weights it.
const SIGNAL = Object.freeze({
	Structure: "structure",
	Styles: "styles",
	Behavior: "behavior",
	A11y: "a11y",
	Framework: "framework",
	Name: "name",
});

const SIGNAL_ORDER = Object.freeze([
	SIGNAL.Structure,
	SIGNAL.Styles,
	SIGNAL.Behavior,
	SIGNAL.A11y,
	SIGNAL.Framework,
	SIGNAL.Name,
]);

// ═══ 2. Severity tiers ══════════════════════════════════════════════════════
// The TIER IS the ESLint severity word. The verdict no longer tiers anything —
// the rule reports at whatever severity its config gives it — but the report
// layer still names the two words.
const TIER = Object.freeze({
	Error: "error",
	Warn: "warn",
});

const TIER_ORDER = Object.freeze([TIER.Error, TIER.Warn]);

// ═══ 2b. The evidence vocabulary ════════════════════════════════════════════
// A verdict is produced ONLY by the generic scoring engine: six categories, each
// holding rules, every rule naming one comparison. The ids live here (the engine
// itself carries no domain vocabulary); the numbers live in
// `config/defaults.ts`.
const CATEGORY = Object.freeze({
	Structure: "structure",
	Styles: "styles",
	Behavior: "behavior",
	Accessibility: "accessibility",
	Framework: "framework",
	Name: "name",
});

/** What one comparison ended as, in the engine's own words. */
const EVIDENCE_STATE = Object.freeze({
	Match: "match",
	Mismatch: "mismatch",
	Partial: "partial",
	Unavailable: "unavailable",
	NotApplicable: "notApplicable",
});

const RULE = Object.freeze({
	// structure: the rendered element lists, aligned in document order
	ElementTag: "structure.elementTag",
	ElementText: "structure.elementText",
	ElementCount: "structure.elementCount",
	// styles: the declarations of the paired elements, one family per property
	Offsets: "styles.offsets",
	Layout: "styles.layout",
	Typography: "styles.typography",
	Colors: "styles.colors",
	Interaction: "styles.interaction",
	// behavior: the authored handlers, one rule per event
	OnClick: "behavior.onClick",
	OnChange: "behavior.onChange",
	OnSubmit: "behavior.onSubmit",
	OnInput: "behavior.onInput",
	OnKeyDown: "behavior.onKeyDown",
	OnKeyUp: "behavior.onKeyUp",
	OnFocus: "behavior.onFocus",
	OnBlur: "behavior.onBlur",
	OnMouseEnter: "behavior.onMouseEnter",
	OnMouseLeave: "behavior.onMouseLeave",
	OtherHandler: "behavior.otherHandler",
	InteractiveTag: "behavior.interactiveTag",
	// accessibility: what a screen reader announces
	Role: "accessibility.role",
	Name: "accessibility.name",
	State: "accessibility.state",
	// framework: the child components and the props on both sides
	ChildComponent: "framework.childComponent",
	PassedProp: "framework.passedProp",
	AcceptedProp: "framework.acceptedProp",
	// name: the declaration name and the file basename
	Spelling: "name.spelling",
	Token: "name.token",
	FileBasename: "name.fileBasename",
});

/** The rules of each category, in the order the report reads them. */
const CATEGORY_RULES = Object.freeze({
	[CATEGORY.Structure]: Object.freeze([RULE.ElementTag, RULE.ElementText, RULE.ElementCount]),
	[CATEGORY.Styles]: Object.freeze([RULE.Offsets, RULE.Layout, RULE.Typography, RULE.Colors, RULE.Interaction]),
	[CATEGORY.Behavior]: Object.freeze([
		RULE.OnClick,
		RULE.OnChange,
		RULE.OnSubmit,
		RULE.OnInput,
		RULE.OnKeyDown,
		RULE.OnKeyUp,
		RULE.OnFocus,
		RULE.OnBlur,
		RULE.OnMouseEnter,
		RULE.OnMouseLeave,
		RULE.OtherHandler,
		RULE.InteractiveTag,
	]),
	[CATEGORY.Accessibility]: Object.freeze([RULE.Role, RULE.Name, RULE.State]),
	[CATEGORY.Framework]: Object.freeze([RULE.ChildComponent, RULE.PassedProp, RULE.AcceptedProp]),
	[CATEGORY.Name]: Object.freeze([RULE.Spelling, RULE.Token, RULE.FileBasename]),
});

/** The engine's vocabulary: which categories exist and which rules each holds. */
const VOCABULARY = Object.freeze({
	categories: Object.freeze(Object.values(CATEGORY)),
	rules: CATEGORY_RULES,
});

/** The report's signal key of each category (the page calls accessibility `a11y`). */
const CATEGORY_SIGNAL = Object.freeze({
	[CATEGORY.Structure]: "structure",
	[CATEGORY.Styles]: "styles",
	[CATEGORY.Behavior]: "behavior",
	[CATEGORY.Accessibility]: "a11y",
	[CATEGORY.Framework]: "framework",
	[CATEGORY.Name]: "name",
});

// The FIVE style families, in the order a property is looked up. Every property
// belongs to exactly ONE family, so no declaration is compared twice.
const STYLE_FAMILY = Object.freeze({
	Offsets: "styles.offsets",
	Layout: "styles.layout",
	Typography: "styles.typography",
	Colors: "styles.colors",
	Interaction: "styles.interaction",
});

const STYLE_FAMILY_ORDER = Object.freeze([
	STYLE_FAMILY.Offsets,
	STYLE_FAMILY.Layout,
	STYLE_FAMILY.Typography,
	STYLE_FAMILY.Colors,
	STYLE_FAMILY.Interaction,
]);

// Exact property names of each family. A family may also own a PREFIX (see
// `STYLE_PREFIXES`); the exact names come first in the lookup order.
const STYLE_PROPERTIES = Object.freeze({
	[STYLE_FAMILY.Offsets]: Object.freeze(["position", "top", "right", "bottom", "left", "z-index"]),
	[STYLE_FAMILY.Layout]: Object.freeze([
		"display",
		"width",
		"height",
		"gap",
		"row-gap",
		"column-gap",
		"box-sizing",
		"aspect-ratio",
		"transform",
		"visibility",
		"order",
		"float",
		"clear",
		"object-fit",
		"object-position",
		"flex",
		"flex-direction",
		"flex-wrap",
		"flex-grow",
		"flex-shrink",
		"flex-basis",
		"align-items",
		"align-self",
		"align-content",
		"justify-content",
		"justify-items",
		"justify-self",
		"place-items",
		"place-content",
		"grid",
		"grid-template",
		"grid-template-columns",
		"grid-template-rows",
		"grid-template-areas",
		"grid-auto-columns",
		"grid-auto-rows",
		"grid-auto-flow",
		"grid-area",
		"grid-column",
		"grid-row",
		"text-overflow",
		"overflow-wrap",
		"contain",
		"contain-intrinsic-size",
	]),
	[STYLE_FAMILY.Typography]: Object.freeze([
		"font",
		"line-height",
		"letter-spacing",
		"word-spacing",
		"text-align",
		"text-transform",
		"text-indent",
		"text-shadow",
		"white-space",
		"writing-mode",
		"word-break",
		"font-kerning",
	]),
	[STYLE_FAMILY.Colors]: Object.freeze(["color", "caret-color", "accent-color", "box-shadow", "opacity", "background"]),
	[STYLE_FAMILY.Interaction]: Object.freeze(["cursor", "pointer-events", "user-select", "touch-action"]),
});

/** Prefixes (CSS shorthands and long hands) owned by each family, checked after the exact names. */
const STYLE_PREFIXES = Object.freeze({
	[STYLE_FAMILY.Offsets]: Object.freeze(["inset"]),
	[STYLE_FAMILY.Layout]: Object.freeze(["margin", "padding", "overflow", "grid-", "flex-", "min-", "max-"]),
	[STYLE_FAMILY.Typography]: Object.freeze(["font-", "text-decoration"]),
	[STYLE_FAMILY.Colors]: Object.freeze(["background-", "border-", "outline-"]),
	[STYLE_FAMILY.Interaction]: Object.freeze([]),
});

// The words a component NAME may share with no meaning: `PrimaryButton` and
// `SettingsButton` agree on nothing but a generic word.
const GENERIC_NAME_WORDS = Object.freeze([
	"button",
	"field",
	"input",
	"select",
	"box",
	"list",
	"item",
	"row",
	"cell",
	"icon",
	"label",
	"value",
	"text",
	"data",
	"info",
	"meta",
	"main",
	"base",
	"option",
	"panel",
	"view",
	"form",
	"card",
	"tag",
	"chip",
	"badge",
	"menu",
	"bar",
	"grid",
	"table",
	"section",
	"state",
	"wrapper",
	"container",
	"content",
	"component",
]);

// The wrapper tags the parser and the renderer add around children: never
// elements of their own.
const DOM_WRAPPER_TAGS = Object.freeze(["fragment", "children", "text"]);

// ═══ 2c. The accessibility vocabulary ═══════════════════════════════════════
// The implicit role of a tag, the role of an `input[type]`, the tags whose
// accessible name may come from the text they wrap, and the state attributes
// that are each their own observation.
const A11Y_IMPLICIT_ROLE = Object.freeze({
	button: "button",
	a: "link",
	article: "article",
	select: "combobox",
	textarea: "textbox",
	img: "img",
	nav: "navigation",
	search: "search",
	main: "main",
	header: "banner",
	footer: "contentinfo",
	aside: "complementary",
	form: "form",
	fieldset: "group",
	h1: "heading",
	h2: "heading",
	h3: "heading",
	h4: "heading",
	h5: "heading",
	h6: "heading",
	ul: "list",
	ol: "list",
	li: "listitem",
	table: "table",
	dialog: "dialog",
	option: "option",
	progress: "progressbar",
});

const A11Y_INPUT_ROLE = Object.freeze({
	button: "button",
	submit: "button",
	reset: "button",
	checkbox: "checkbox",
	radio: "radio",
	range: "slider",
	number: "spinbutton",
	search: "searchbox",
	email: "textbox",
	tel: "textbox",
	url: "textbox",
	password: "textbox",
	text: "textbox",
});

// Only elements whose ARIA role takes a name from content; generic and phrasing
// containers — div, span, p, strong, em … — announce nothing themselves, their
// text is read in place.
const A11Y_NAME_FROM_CONTENT = Object.freeze([
	"button",
	"a",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"label",
	"legend",
	"option",
	"summary",
	"figcaption",
	"caption",
	"th",
	"td",
	"dt",
	"dd",
	"li",
	"menuitem",
	"menuitemcheckbox",
	"menuitemradio",
	"tab",
	"treeitem",
	"cell",
	"row",
]);

const A11Y_STATE_ATTRS = Object.freeze([
	"aria-expanded",
	"aria-checked",
	"aria-selected",
	"aria-disabled",
	"aria-pressed",
	"aria-required",
	"aria-invalid",
	"aria-current",
	"aria-level",
]);

// ═══ 3. Kinds of finding ════════════════════════════════════════════════════
// A KIND names WHAT the finding is (geometry). The verdict pipeline produces
// exactly three:
//   duplicate          — two whole components are the same component;
//   duplicatedPart     — a fragment inside a body repeats a canonical component;
//   groupOfDuplicates  — one canonical duplicated by three or more owners.
// The remaining words are DISPLAY-ONLY: the report layer still names them, no
// code in the verdict produces them any more.
const KIND = Object.freeze({
	Duplicate: "duplicate",
	DuplicatedPart: "duplicatedPart",
	GroupOfDuplicates: "groupOfDuplicates",
	// Legacy aliases the report layer reads.
	Similar: "duplicate",
	Part: "duplicatedPart",
	Missing: "missing",
	RawHtml: "rawhtml",
	Dropped: "dropped",
});

const KIND_LIST = Object.freeze([...new Set(Object.values(KIND))]);

// ═══ 3b. Severity of each finding KIND ══════════════════════════════════════
// A KIND says WHAT the finding is; the ESLint severity is the one the config
// gives the rule. These words are the report layer's display vocabulary only.
const KIND_SEVERITY = Object.freeze({
	[KIND.Duplicate]: TIER.Error,
	[KIND.DuplicatedPart]: TIER.Error,
	[KIND.GroupOfDuplicates]: TIER.Error,
	[KIND.Missing]: TIER.Warn,
	[KIND.RawHtml]: TIER.Warn,
	[KIND.Dropped]: "off",
});

/** Every kind the verdict pipeline may produce. */
const VERDICT_KINDS: readonly string[] = Object.freeze([KIND.Duplicate, KIND.DuplicatedPart, KIND.GroupOfDuplicates]);

/** The ESLint severity ("error" / "warn" / "off") of a finding kind. */
const severityOf = (kind) => KIND_SEVERITY[kind] ?? TIER.Warn;

// ═══ 3c. The words a pair carries when a shared usage was removed ═══════════
// Two components that only USE the same declaration are not copies of it. When a
// verdict was compared without such a declaration, the report says so once, with
// the SAME words in the terminal sentence and on the page.
const EXCLUDED_USAGE = Object.freeze({
	/** The page line, before the declaration names. */
	Page: "Compared without shared usage: ",
	/** The tail a verdict sentence carries after its category scores. */
	Sentence: " — compared without shared usage: ",
	/** Why a pair with no own markup left produces no finding. */
	Pruned: "nothing but the shared usage was left to compare",
});

// ═══ 4. Sentence codes — the only source of any verdict/message ═════════════
const CODE = Object.freeze({
	Duplicate: "duplicate",
	Missing: "missing",
	RawHtml: "rawHtml",
	Part: "part",
	FilteredOut: "filteredOut",
	Confidence: "confidence",
	Headline: "headline",
});

const WARN_PREFIX = `[${TOOL}] `;

// ═══ 5. Sides of a comparison ═══════════════════════════════════════════════
// Components compare an app (local) component against a canonical one.
const SIDE = Object.freeze({
	App: "app",
	Canon: "canon",
});

// ═══ 6. Per-row annotation state (the diff gutter) ══════════════════════════
const MARK = Object.freeze({
	Same: "same",
	Differs: "differs",
});

// ═══ 7. Actions a repair can carry ══════════════════════════════════════════
const ACTION = Object.freeze({
	UseCanonical: "use-canonical",
	ExtractComponent: "extract-component",
	ReplaceRawHtml: "replace-raw-html",
	None: "none",
});

// ═══ 8. Tone of a "why" line ════════════════════════════════════════════════
const TONE = Object.freeze({
	Agree: "agree",
	Disagree: "disagree",
	Veto: "veto",
	Off: "off",
});

// ═══ 9. Display-only gate words (the report layer still prints them) ═════════
// The verdict produces NO gates, vetoes or demotions any more: a pair is a
// finding exactly when the engine's score reaches the configured threshold. The
// words below are read only by `report/explain.ts`, which is owned by another
// task; nothing in the pipeline sets them.
const VETO = Object.freeze({
	ThinEvidence: "thinEvidence",
	SmallDom: "smallDom",
});

const GATE_LIMITS = Object.freeze({
	MIN_EVIDENCE_PIECES: 3,
	MIN_SIGNIFICANT_DOM_NODES: 3,
	RUN_DECAY: 0.5,
});

// ═══ 11. Identity and artifacts ═════════════════════════════════════════════
// The rule's published name. Where its index lives and what its files are
// called are OPTIONS (`config/defaults.ts`); `rule.ts`, `index/workflow.ts` and
// `index/worker.ts` read the name.
const RULE_ID = `${PLUGIN}/${TOOL}`;

// The package's own build layout: the folder names the overview bundle is
// written to and read from. These are THIS package's layout, not user config —
// the asset's file name is the `bundleFile` option.
const BUNDLE_LAYOUT = Object.freeze({
	dist: "dist",
	report: "report",
	userReport: "user-report",
	build: "build",
	src: "src",
});

// The build script that emits the prebuilt bundle, named in the one sentence the
// report prints when the asset is missing.
const BUNDLE_BUILD_SCRIPT = "scripts/build-report-bundle.mjs";

/** The shape of what the index stores. Bump it whenever a stored record gains or loses a field. */
const RECORD_VERSION = 3;

/** Which `:`-separated field of a stored fingerprint names the record version:
 *  the fingerprint is `<version>:<record>:<options hash>:<code hash>`, so an index
 *  can be asked whether its facts were written under the shape this build parses. */
const RECORD_VERSION_FIELD = 1;

/** The record version a stored fingerprint names, or null when it names none (an
 *  index written before the fingerprint carried one). Anything but the current
 *  `RECORD_VERSION` means every stored fact came from another record shape. */
const recordVersionOf = (fingerprint: string | null): string | null => {
	const field = fingerprint === null ? undefined : fingerprint.split(":")[RECORD_VERSION_FIELD];

	return typeof field === "string" && field.length > 0 ? field : null;
};

// The `meta` key that stores the canon files resolved OUTSIDE the lint root: the
// warm run re-parses them, because they never enter the manifest.
const CANON_FILES_META = "canonFiles";

// The width of every hash this tool writes (a per-row fingerprint and the tool
// fingerprint alike). A storage decision of THIS tool, handed to
// `@md-code/utils/hash` and `@md-code/utils/hash/node` as an argument.
const HASH_CHARS = 16;

// The suffixes the tool's OWN build output is hashed by (see `index/worker.ts`):
// a statement about what `tsc` and the report bundler emit into `dist`, never
// about the linted project's files.
const DIST_EXTENSIONS: readonly string[] = Object.freeze([".js", ".json"]);

// The entry script this package treats as "the CLI" (a rule may block its own
// thread only there). Read by `index/workflow.ts` and `rule.ts`.
const ESLINT_SCRIPT = "eslint.js";

// The columns of the profile table, their alignment and the total row's label:
// the words of THIS report, handed to the shared profiler at render time.
const PROFILE_TABLE = Object.freeze({
	headers: ["phase", "files", "MB read", "time", "heap peak", "rows"] as const,
	align: ["left", "right", "right", "right", "right", "right"] as const,
	totalLabel: "total",
});

// ═══ 11b. Index states ══════════════════════════════════════════════════════
// What the build writes into `meta.state`, what `ensure` answers the rule, and
// the word for "there is no row at all". Store keeps the string; every reader
// and writer names it through this table.
const INDEX_STATES = ["building", "ready", "failed"] as const;
type IndexState = (typeof INDEX_STATES)[number];
type EnsureState = IndexState;
const STATE_COLD = "cold";
const [STATE_BUILDING, STATE_READY, STATE_FAILED] = INDEX_STATES;
const STATE = Object.freeze({
	Building: STATE_BUILDING,
	Ready: STATE_READY,
	Failed: STATE_FAILED,
	Cold: STATE_COLD,
} as const);
const isIndexState = (value: string): value is IndexState => INDEX_STATES.includes(value as IndexState);

// ═══ 12. Supported option vocabularies ══════════════════════════════════════
// The schema enumerates these and the resolvers validate against the same list,
// so a value is accepted by a rule and parsed by a playground, or by neither.
const SUPPORTED_FRAMEWORKS = Object.freeze(["react", "angular", "vue"]);
const SUPPORTED_STYLE_SYSTEMS = Object.freeze(["tailwind", "scss", "styled-components"]);

// ═══ 13. Storage limits ═════════════════════════════════════════════════════
// SQLite's bound-parameter cap is real, so `IN (…)` lists are chunked; this is
// the one chunk size every query in `index/store.ts` uses.
const QUERY_LIMITS = Object.freeze({
	PARAM_BATCH: 400,
});

export { SIGNAL, SIGNAL_ORDER, TIER, TIER_ORDER, CATEGORY, EVIDENCE_STATE, RULE, CATEGORY_RULES, VOCABULARY, CATEGORY_SIGNAL, STYLE_FAMILY, STYLE_FAMILY_ORDER, STYLE_PROPERTIES, STYLE_PREFIXES, GENERIC_NAME_WORDS, DOM_WRAPPER_TAGS, A11Y_IMPLICIT_ROLE, A11Y_INPUT_ROLE, A11Y_NAME_FROM_CONTENT, A11Y_STATE_ATTRS, KIND, KIND_LIST, VERDICT_KINDS, KIND_SEVERITY, severityOf, EXCLUDED_USAGE, CODE, WARN_PREFIX, SIDE, MARK, ACTION, TONE, VETO, GATE_LIMITS, TOOL, PLUGIN, RULE_ID, BUNDLE_LAYOUT, BUNDLE_BUILD_SCRIPT, RECORD_VERSION, RECORD_VERSION_FIELD, recordVersionOf, CANON_FILES_META, HASH_CHARS, DIST_EXTENSIONS, ESLINT_SCRIPT, PROFILE_TABLE, INDEX_STATES, STATE_COLD, STATE, isIndexState, SUPPORTED_FRAMEWORKS, SUPPORTED_STYLE_SYSTEMS, QUERY_LIMITS };

export type { EnsureState, IndexState };
