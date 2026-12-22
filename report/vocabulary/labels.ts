"use strict";

// The words the report uses for the five comparison groups. A signal is named
// once here and read back by the HTML page, so "structure 0.80" in the picture
// and the blue bar in the legend are the same thing. The colour is the ONE
// colour of that signal everywhere.
//
// The signal keys are the new engine's CU categories (config/schema.ts); the
// labels, colours and descriptions are the restored report vocabulary.

const SIGNALS = [
	{
		key: "structure",
		label: "Structure",
		short: "struct",
		color: "#6ea8fe",
		what: "the DOM tree and its styling (tags, CSS, text)",
		middle: "html snapshot",
	},
	{
		key: "styles",
		label: "Styles",
		short: "styles",
		color: "#e879a0",
		what: "the CSS that matters per element: typography for text, layout for containers, offsets when positioned, colors and surfaces",
		middle: "resolved css",
	},
	{
		key: "behavior",
		label: "Behavior",
		short: "behav",
		color: "#f0a35e",
		what: "the events the component handles (onClick, onChange…)",
		middle: "html snapshot",
	},
	{
		key: "a11y",
		label: "Accessibility",
		short: "a11y",
		color: "#56c8a8",
		what: "the ARIA roles / attributes and test ids",
		middle: "screen reader",
	},
	{
		key: "framework",
		label: "Framework",
		short: "fw",
		color: "#b48ef0",
		what: "the props it takes and the child components it renders",
		middle: "html snapshot",
	},
];

const SIGNAL_KEYS = SIGNALS.map((s) => s.key);

const signalOf = (key: string) => SIGNALS.find((s) => s.key === key) ?? SIGNALS[0];

const signalColor = (key: string) => signalOf(key).color;

/** The finding kinds of the report (the decision-maker's `DecisionKind`). */
const KIND = Object.freeze({
	Duplicate: "duplicate",
	DuplicatedPart: "duplicatedPart",
	GroupOfDuplicates: "groupOfDuplicates",
	Missing: "missing",
	RawHtml: "rawhtml",
	Dropped: "dropped",
});

const KIND_LIST = Object.freeze([
	KIND.Duplicate,
	KIND.GroupOfDuplicates,
	KIND.DuplicatedPart,
]);

/** The one severity a finding has. */
const TIER = Object.freeze({ Error: "error" });

/** The severity of a finding kind (the page's display vocabulary only). */
const severityOf = (key: string): string =>
	key === KIND.Duplicate || key === KIND.GroupOfDuplicates || key === KIND.DuplicatedPart
		? TIER.Error
		: "off";

// What each KIND of match IS. KIND and SEVERITY are two axes: the KIND chip
// names what the match is; a small SEVERITY badge sits beside it (see
// SEVERITY_BADGE).
const KINDS: Readonly<Record<string, { label: string; color: string; action: string }>> = {
	[KIND.DuplicatedPart]: { label: "Partial", color: "#b48ef0", action: "reuse the canonical component" },
	[KIND.GroupOfDuplicates]: { label: "Group of duplicates", color: "#b48ef0", action: "extract a shared component" },
	[KIND.Duplicate]: { label: "Duplicate", color: "#6ea8fe", action: "reuse the canonical component" },
	[KIND.Missing]: { label: "Missing component", color: "#56c8a8", action: "extract a shared component" },
	[KIND.RawHtml]: { label: "Raw HTML", color: "#e879a0", action: "replace with the canonical component" },
	[KIND.Dropped]: { label: "Filtered out", color: "#6b7788", action: "none — a filter explained it away" },
};

const KIND_CHIPS = Object.freeze(KIND_LIST.filter((k) => k !== KIND.Duplicate));

// SEVERITY is the separate axis: a finding carries the one severity `error`
// (`DecisionSeverity`), and `off` is "no severity" for a kind that is not a
// finding. It is a small badge next to the KIND word, never a replacement.
const SEVERITY_BADGE: Readonly<Record<string, { label: string; color: string }>> = Object.freeze({
	error: { label: "Error", color: "#ff6b6b" },
	off: { label: "", color: "#6b7788" },
});

const severityBadge = (severity: string) => SEVERITY_BADGE[severity] ?? SEVERITY_BADGE.off;

const kindOf = (key: string) => KINDS[key] ?? { label: "", color: "", action: "" };

// The colour a kind chip is painted with. A chip-less kind (`duplicate`)
// falls back to the one severity colour; a kind that is not a finding reads
// `off`.
const chipColorOf = (key: string) => kindOf(key).color || severityBadge(severityOf(key)).color;

const KIND_TILES = Object.freeze([
	{ key: KIND.DuplicatedPart, label: "Partials" },
	{ key: KIND.GroupOfDuplicates, label: "Groups of duplicates" },
	{ key: KIND.Missing, label: "Missing components" },
	{ key: KIND.RawHtml, label: "Raw HTML" },
	{ key: KIND.Dropped, label: "Filtered out" },
]);

const TIER_LABEL: Readonly<Record<string, string>> = {
	[TIER.Error]: "Error (score ≥ error threshold)",
	none: "Below every threshold",
};

// The words the verdict panel prints for the scoring model: a category and a
// rule id in the engine, a human caption on the page.
const CATEGORY_LABEL: Readonly<Record<string, string>> = Object.freeze({
	structure: "Structure",
	styles: "Styles",
	behavior: "Behavior",
	a11y: "Accessibility",
	framework: "Framework",
});

/** The matcher rules of the new engine, with their reader-facing labels. */
const RULE_LABEL: Readonly<Record<string, string>> = Object.freeze({
	dom_tag: "DOM tag",
	dom_tree_align: "DOM tree alignment",
	css_numeric: "Numeric CSS value",
	css_color: "CSS color",
	css_keyword: "CSS keyword",
	css_complex: "Complex CSS value",
	component_ref: "Component reference",
	component_props: "Component prop",
	landmark_heading: "Heading landmark",
	button_type: "Button type",
	aria_attr: "ARIA attribute",
	description_list: "Description list",
	definition_term: "Definition term",
	definition_detail: "Definition detail",
	description_pairs: "Description pairs",
	event_handler: "Event handler",
	prop_binding: "Prop binding",
});

/** The rules each comparison category holds, in reading order. */
const CATEGORY_RULES: Readonly<Record<string, readonly string[]>> = Object.freeze({
	structure: ["dom_tag", "dom_tree_align"],
	styles: ["css_numeric", "css_color", "css_keyword", "css_complex"],
	framework: ["component_ref", "component_props"],
	a11y: [
		"landmark_heading",
		"button_type",
		"aria_attr",
		"description_list",
		"definition_term",
		"definition_detail",
		"description_pairs",
	],
	behavior: ["event_handler", "prop_binding"],
});

/** One rule name segment, worded for a reader. */
const ruleWords = (id: string): string => {
	const known = RULE_LABEL[id];
	if (known !== undefined) return known;
	const words = id
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/[_-]+/g, " ")
		.trim()
		.toLowerCase();

	return words.length === 0 ? id : words.charAt(0).toUpperCase() + words.slice(1);
};

/** A rule id → the caption the verdict panel prints for it. */
const ruleLabel = (id: string): string => {
	const known = RULE_LABEL[id];
	if (known !== undefined) return known;
	if (id.includes("~")) {
		const [left = "", right = ""] = id.split("~");

		return `${ruleWords(left)} ↔ ${ruleWords(right)}`;
	}
	const last = id.slice(id.lastIndexOf(".") + 1);

	return ruleWords(last);
};

export {
	SIGNALS,
	SIGNAL_KEYS,
	signalOf,
	signalColor,
	KIND,
	KIND_LIST,
	TIER,
	severityOf,
	KINDS,
	kindOf,
	chipColorOf,
	KIND_CHIPS,
	SEVERITY_BADGE,
	severityBadge,
	KIND_TILES,
	TIER_LABEL,
	CATEGORY_LABEL,
	RULE_LABEL,
	CATEGORY_RULES,
	ruleLabel,
};
