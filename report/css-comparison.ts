"use strict";

// packages/component-uniqueness/report/css-comparison.ts — CSS MATCHING · which
// styles matter for which element, for the report's five-column styles board.
//
// Two buttons are both buttons — but is one blue and the other red? Styles are
// compared per ELEMENT ROLE: what matters for a text element is not what matters
// for a container. A property is compared only when it is RELEVANT to the
// element's role; an irrelevant difference (a container's font-size) is not
// evidence either way. Values are normalized before comparison (case,
// whitespace, `0px` ≡ `0`).
//
// The board hands in the declarations of the styled block a component renders
// (its root declarations, keyed by property): the codec keeps them per block,
// not per expanded DOM node, so the root declarations stand for the element.

import type { CanonicalCssDecl } from "@md-code/utils/normalize";

/** The groups of properties a role activates — the CSS grammar's own families. */
const TYPOGRAPHY: readonly string[] = [
        "font", "font-family", "font-size", "font-weight", "font-style", "font-variant", "line-height",
        "letter-spacing", "word-spacing", "text-align", "text-decoration", "text-decoration-line",
        "text-decoration-color", "text-decoration-style", "text-transform", "text-indent", "text-shadow",
        "white-space", "writing-mode",
];
const COLOR: readonly string[] = ["color", "caret-color", "accent-color"];
const SURFACE: readonly string[] = [
        "background", "background-color", "background-image", "background-size", "background-position",
        "background-repeat", "background-blend-mode", "border", "border-width", "border-style", "border-color",
        "border-top", "border-right", "border-bottom", "border-left", "border-top-width", "border-top-style",
        "border-top-color", "border-right-width", "border-right-style", "border-right-color",
        "border-bottom-width", "border-bottom-style", "border-bottom-color", "border-left-width",
        "border-left-style", "border-left-color", "border-radius", "border-top-left-radius",
        "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius", "box-shadow",
        "outline", "outline-width", "outline-style", "outline-color", "opacity", "filter", "backdrop-filter",
        "mix-blend-mode",
];
const LAYOUT: readonly string[] = [
        "display", "flex", "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis", "flex-flow",
        "align-items", "align-self", "align-content", "justify-content", "justify-items", "justify-self", "gap",
        "row-gap", "column-gap", "grid", "grid-template", "grid-template-columns", "grid-template-rows",
        "grid-template-areas", "grid-auto-columns", "grid-auto-rows", "grid-auto-flow", "grid-column", "grid-row",
        "grid-area", "grid-gap", "width", "min-width", "max-width", "height", "min-height", "max-height",
        "aspect-ratio", "box-sizing", "overflow", "overflow-x", "overflow-y", "margin", "margin-top",
        "margin-right", "margin-bottom", "margin-left", "margin-inline", "margin-block", "padding", "padding-top",
        "padding-right", "padding-bottom", "padding-left", "padding-inline", "padding-block", "float", "clear",
        "order", "visibility", "object-fit", "object-position", "transform", "translate", "scale", "rotate",
];
const OFFSETS: readonly string[] = [
        "position", "top", "right", "bottom", "left", "z-index", "inset", "inset-block", "inset-inline",
];
const INTERACTION: readonly string[] = ["cursor", "pointer-events", "user-select", "touch-action"];

const TEXT_TAGS: ReadonlySet<string> = new Set([
        "button", "a", "span", "b", "strong", "i", "em", "u", "s", "small", "sub", "sup", "label",
        "h1", "h2", "h3", "h4", "h5", "h6", "p", "code", "pre", "kbd", "samp", "var", "cite", "q", "abbr",
        "mark", "time", "legend", "summary", "figcaption", "input", "textarea", "select", "option",
]);
const CONTAINER_TAGS: ReadonlySet<string> = new Set([
        "div", "main", "section", "header", "footer", "nav", "aside", "article", "fieldset", "form", "ul", "ol",
        "li", "dl", "dt", "dd", "table", "thead", "tbody", "tr", "td", "th", "figure", "address", "details",
        "dialog", "picture", "video", "canvas", "svg",
]);
const POSITIONED_VALUES: ReadonlySet<string> = new Set(["relative", "absolute", "fixed", "sticky"]);

/** The role of an element decides which property groups are compared. */
const roleOf = (
        tag: string | undefined,
        css: Readonly<Record<string, string>>,
): { isText: boolean; isContainer: boolean; positioned: boolean; hasSurface: boolean } => {
        const name = String(tag ?? "").toLowerCase();
        const position = String(css.position ?? "").toLowerCase();

        return {
                isText: TEXT_TAGS.has(name),
                isContainer: CONTAINER_TAGS.has(name) && !TEXT_TAGS.has(name),
                positioned: POSITIONED_VALUES.has(position),
                hasSurface: SURFACE.some((prop) => css[prop] !== undefined),
        };
};

/** The properties that MATTER for one element: the union of the groups its role activates. */
const relevantProps = (tag: string | undefined, css: Readonly<Record<string, string>>): ReadonlySet<string> => {
        const role = roleOf(tag, css);
        const props = new Set<string>(["position"]);
        if (role.isText) {
                for (const prop of TYPOGRAPHY) props.add(prop);
                for (const prop of COLOR) props.add(prop);
                for (const prop of INTERACTION) props.add(prop);
        }
        if (role.isContainer || role.positioned) {
                for (const prop of LAYOUT) props.add(prop);
        }
        if (role.positioned) {
                for (const prop of OFFSETS) props.add(prop);
        }
        if (role.hasSurface || role.isText) {
                for (const prop of SURFACE) props.add(prop);
        }

        return props;
};

/** Normalize a value so `0px` ≡ `0`, `RED` ≡ `red`, `1px  solid` ≡ `1px solid`. */
const normalizeValue = (value: unknown): string =>
        String(value ?? "")
                .toLowerCase()
                .replace(/\s+/g, " ")
                .replace(/\b0(px|em|rem|%|vh|vw)\b/g, "0")
                .trim();

/** One property's verdict between two matched elements. */
interface CssComparisonRow {
        readonly prop: string;
        readonly left: string | null;
        readonly right: string | null;
        readonly same: boolean;
}

/** What the comparator says about two matched elements' styles. */
interface CssComparison {
        readonly rows: readonly CssComparisonRow[];
        readonly same: number;
        readonly total: number;
        readonly score: number;
}

/**
 * Compare the styles of two matched elements. Only RELEVANT properties count; a
 * property present on one side only is a difference (one button has a shadow,
 * the other does not). Returns the per-property verdicts and an agreement score.
 */
const compareCss = (
        leftTag: string | undefined,
        leftCss: unknown,
        rightTag: string | undefined,
        rightCss: unknown,
): CssComparison => {
        const left = (leftCss ?? {}) as Readonly<Record<string, string>>;
        const right = (rightCss ?? {}) as Readonly<Record<string, string>>;
        const relevant = new Set([...relevantProps(leftTag, left), ...relevantProps(rightTag, right)]);
        const props = [...relevant]
                .filter((prop) => left[prop] !== undefined || right[prop] !== undefined)
                .sort();
        const rows: CssComparisonRow[] = [];
        let same = 0;
        for (const prop of props) {
                const leftValue = left[prop] === undefined ? null : normalizeValue(left[prop]);
                const rightValue = right[prop] === undefined ? null : normalizeValue(right[prop]);
                const equal = leftValue !== null && rightValue !== null && leftValue === rightValue;
                if (equal) same += 1;
                rows.push({ prop, left: leftValue, right: rightValue, same: equal });
        }

        return { rows, same, total: props.length, score: props.length === 0 ? 1 : same / props.length };
};

/** The declarations of a styled block as the board reads them: property → value. */
const cssOfDecls = (decls: readonly CanonicalCssDecl[]): Readonly<Record<string, string>> =>
        Object.fromEntries(
                decls
                        // The root element's declarations: a nested selector (`&:hover`, `& > span`)
                        // styles something else, the codec spells its path with a separator.
                        .filter((decl) => !/[&>~:+\s]/.test(decl.elementPath) && !decl.elementPath.includes("&"))
                        .map((decl) => [decl.prop, decl.rawText]),
        );

export { compareCss, cssOfDecls, normalizeValue, relevantProps, roleOf };
export type { CssComparison, CssComparisonRow };
