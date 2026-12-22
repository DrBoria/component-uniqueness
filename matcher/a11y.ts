"use strict";

// packages/component-uniqueness/matcher/a11y.ts — the A11Y category (§5,
// "Example 1", step 2: 3 a11y matches).
//
// What is compared: accessibility-related attributes on elements and their
// presence as landmarks (semantic tag names like `section`, `h2`, `button`).
//
//   landmark_heading  the document headings (h1–h6) are present on both sides
//                     → match; one side has a heading but the other doesn't
//                     → mismatch; no headings on either side → unavailable
//   button_type       the type attribute of a button: `type="button"` (the safe
//                     default for non-submit buttons); absent → unavailable
//   aria_attr         any aria-* attribute on an interactive element (section,
//                     button, link): the attribute name is the observation target,
//                     the value (if readable) is compared; absent on both sides
//                     → unavailable
//
// ARIA attributes (`aria-pressed`, `aria-label`, etc.) start with `aria-*`.
// The correlation key: `aria:<attrname>` for ARIA, `heading:<level>` for headings.

import type { Observation, Place } from "@md-code/utils/evidence/scoring";
import { observed, placeOf } from "@md-code/utils/evidence/scoring";
import type { OriginSpan } from "@md-code/utils/normalize";
import type { CanonicalHtmlAttr } from "@md-code/utils/normalize/markup/react-html";

const CATEGORY = "a11y";
const RULE_LANDMARK_HEADING = "landmark_heading";
const RULE_BUTTON_TYPE = "button_type";
const RULE_ARIA_ATTR = "aria_attr";

/** Description-list structure counts: `<dl>`/`<dt>`/`<dd>` landmarks of the tree. */
interface DescriptionCounts {
	readonly dl: number;
	readonly dt: number;
	readonly dd: number;
}

/** Collect from node forms: landmarks, buttons with type, ARIA attributes, description lists. */
interface A11yNode {
	readonly tag: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly reference?: boolean;
	readonly origin?: OriginSpan;
}

/** One a11y fact carries the place its element was written on (§5.0) and, for
 * a value-bearing attribute, the readable value the source wrote. */
interface Fact {
	readonly rule: string;
	readonly key: string;
	readonly read?: string | null;
	readonly origin?: OriginSpan;
}

const placeFromFact = (fact: Fact | undefined): Place | undefined => placeOf(fact?.origin);

const collectA11yFacts = (
	forms: readonly { readonly nodes: readonly A11yNode[] }[],
): readonly {
	headings: readonly Fact[];
	buttonTypes: readonly Fact[];
	ariaAttrs: readonly Fact[];
	description: DescriptionCounts;
	/** The origin of the FIRST element this record wrote (`dl`/`dt`/`dd` when the
	 * form carries a description list, `undefined` when it wrote none) — the place
	 * the description rules carry when the pair's own facts hold no fact. */
	firstElementOrigin?: OriginSpan;
}[] => {
	const out: {
		headings: Fact[];
		buttonTypes: Fact[];
		ariaAttrs: Fact[];
		description: DescriptionCounts;
		firstElementOrigin?: OriginSpan;
	}[] = [];

	for (const form of forms) {
		const headings: Fact[] = [];
		const buttonTypes: Fact[] = [];
		const ariaAttrs: Fact[] = [];
		const description = { dl: 0, dt: 0, dd: 0 };
		let firstElementOrigin: OriginSpan | undefined;

		for (const node of form.nodes) {
			if (node.reference === true) continue; // a component reference is not a real HTML node
			if (firstElementOrigin === undefined && node.origin !== undefined) firstElementOrigin = node.origin;
			const tag = node.tag.toLowerCase();
			if (/^h[1-6]$/.test(tag)) {
				const level = Number(tag[1]);
				headings.push({ rule: `heading:${level}`, key: `heading:${level}`, origin: node.origin });
			}
			if (tag === "dl") description.dl += 1;
			if (tag === "dt") description.dt += 1;
			if (tag === "dd") description.dd += 1;
			if (tag === "button") {
				// The type attribute of the button (§5, Example 1: `button[type="button"]`
				// compares the value the source wrote, `"button"`); a bare `disabled`-style
				// attribute carries no value and is absent, not a fact.
				const attr = node.attributes.find((a) => a.name === "type");
				if (attr?.value !== null && attr?.value !== undefined) {
					buttonTypes.push({ rule: RULE_BUTTON_TYPE, key: attr.value, origin: node.origin });
				}
			}
			// All aria-* attributes on any element. An attribute carries no span of
			// its own, so the fact anchors to the span of the element that wrote it.
			for (const attr of node.attributes) {
				if (attr.name.startsWith("aria-")) {
					ariaAttrs.push({ rule: RULE_ARIA_ATTR, key: attr.name, read: attr.read, origin: node.origin });
				}
			}
		}

		out.push({ headings, buttonTypes, ariaAttrs, description, ...(firstElementOrigin === undefined ? {} : { firstElementOrigin }) });
	}

	return out;
};

/** The a11y comparison of a pair: one observation per accessibility fact. */
const matchA11y = (
	leftForms: readonly { readonly nodes: readonly A11yNode[] }[],
	rightForms: readonly { readonly nodes: readonly A11yNode[] }[],
): readonly Observation[] => {
	const leftFacts = collectA11yFacts(leftForms);
	const rightFacts = collectA11yFacts(rightForms);
	const out: Observation[] = [];

	// landmark_heading: count on each side, compare. Absent on both sides is
	// `notApplicable` (the comparison does not apply), not a failed comparison.
	const leftHeadings = leftFacts[0]?.headings ?? [];
	const rightHeadings = rightFacts[0]?.headings ?? [];
	if (leftHeadings.length > 0 && rightHeadings.length > 0) {
		out.push(observed(CATEGORY, RULE_LANDMARK_HEADING, "match", 1, "heading", { a: placeFromFact(leftHeadings[0]), b: placeFromFact(rightHeadings[0]) }));
	} else if (leftHeadings.length > 0) {
		out.push(observed(CATEGORY, RULE_LANDMARK_HEADING, "mismatch", 0, "heading", { a: placeFromFact(leftHeadings[0]) }));
	} else if (rightHeadings.length > 0) {
		out.push(observed(CATEGORY, RULE_LANDMARK_HEADING, "mismatch", 0, "heading", { b: placeFromFact(rightHeadings[0]) }));
	} else {
		out.push(observed(CATEGORY, RULE_LANDMARK_HEADING, "notApplicable", 0, "heading"));
	}

	// button_type: the first button's type on each side.
	const leftButtonTypes = leftFacts[0]?.buttonTypes ?? [];
	const rightButtonTypes = rightFacts[0]?.buttonTypes ?? [];
	if (leftButtonTypes.length === 0 && rightButtonTypes.length === 0) {
		out.push(observed(CATEGORY, RULE_BUTTON_TYPE, "notApplicable", 0, "button"));
	} else if (leftButtonTypes.length === 0) {
		out.push(observed(CATEGORY, RULE_BUTTON_TYPE, "mismatch", 0, rightButtonTypes[0]!.key, { b: placeFromFact(rightButtonTypes[0]) }));
	} else if (rightButtonTypes.length === 0) {
		out.push(observed(CATEGORY, RULE_BUTTON_TYPE, "mismatch", 0, leftButtonTypes[0]!.key, { a: placeFromFact(leftButtonTypes[0]) }));
	} else {
		const leftType = leftButtonTypes[0]!;
		const rightType = rightButtonTypes[0]!;
		if (leftType.key === rightType.key) {
			out.push(observed(CATEGORY, RULE_BUTTON_TYPE, "match", 1, leftType.key, { a: placeFromFact(leftType), b: placeFromFact(rightType) }));
		} else {
			out.push(observed(CATEGORY, RULE_BUTTON_TYPE, "mismatch", 0, `${leftType.key}~${rightType.key}`, { a: placeFromFact(leftType), b: placeFromFact(rightType) }));
		}
	}

	// aria_attrs: compare the set of ARIA attribute names (and optionally values).
	const leftAria = new Map<string, Fact>();
	const rightAria = new Map<string, Fact>();
	for (const fact of leftFacts) for (const attr of fact.ariaAttrs) leftAria.set(attr.key, attr);
	for (const fact of rightFacts) for (const attr of fact.ariaAttrs) rightAria.set(attr.key, attr);

	// Every aria attribute of either side is a fact; a name only one side carries
	// is a mismatch, an absent-everywhere category is notApplicable.
	const seen = new Set<string>();
	for (const [name] of leftAria.entries()) seen.add(name);
	for (const [name] of rightAria.entries()) seen.add(name);
	if (seen.size === 0) {
		out.push(observed(CATEGORY, RULE_ARIA_ATTR, "notApplicable", 0, "aria"));
	} else {
		for (const attr of seen) {
			const leftFact = leftAria.get(attr);
			const rightFact = rightAria.get(attr);
			if (leftFact === undefined || rightFact === undefined) {
				// only one side carries the name: one mismatch on that side's element.
				out.push(observed(CATEGORY, RULE_ARIA_ATTR, "mismatch", 0, attr, leftFact === undefined ? { b: placeFromFact(rightFact) } : { a: placeFromFact(leftFact) }));
			} else if (leftFact.read === null || rightFact.read === null) {
				out.push(observed(CATEGORY, RULE_ARIA_ATTR, "unavailable", 0, attr));
			} else if (leftFact.read === rightFact.read) {
				out.push(observed(CATEGORY, RULE_ARIA_ATTR, "match", 1, attr, { a: placeFromFact(leftFact), b: placeFromFact(rightFact) }));
			} else {
				out.push(observed(CATEGORY, RULE_ARIA_ATTR, "mismatch", 0, attr, { a: placeFromFact(leftFact), b: placeFromFact(rightFact) }));
			}
		}
	}

	// Description lists: `<dl>`/`<dt>`/`<dd>` landmarks and their pairing are what a
	// screen reader announces; a generic wrapper around the detail text (`div` vs
	// `span`) does not change it (the role and name of `dt`/`dd` stay the same).
	// The observation is about the whole category on each side: it carries the
	// place of the first element each side wrote, when there is one.
	const leftDescription = leftFacts[0]?.description ?? { dl: 0, dt: 0, dd: 0 };
	const rightDescription = rightFacts[0]?.description ?? { dl: 0, dt: 0, dd: 0 };
	const firstLeftAria = leftAria.values().next().value;
	const firstRightAria = rightAria.values().next().value;
	// The description rules are about every `<dl>`/`<dt>`/`<dd>` on a side, not
		// about one attribute: they carry the place of the first element each side
		// wrote (the fact's own span when the side has one, otherwise the first
		// element of the record).
		const leftPlace = placeOf(firstLeftAria?.origin) ?? placeOf(leftFacts[0]?.firstElementOrigin);
		const rightPlace = placeOf(firstRightAria?.origin) ?? placeOf(rightFacts[0]?.firstElementOrigin);
	const descriptionFacts: readonly (readonly [string, number, number])[] = [
		["description_list", leftDescription.dl, rightDescription.dl],
		["definition_term", leftDescription.dt, rightDescription.dt],
		["definition_detail", leftDescription.dd, rightDescription.dd],
		[
			"description_pairs",
			Math.min(leftDescription.dt, leftDescription.dd),
			Math.min(rightDescription.dt, rightDescription.dd),
		],
	];
	for (const [rule, leftCount, rightCount] of descriptionFacts) {
		if (leftCount === 0 && rightCount === 0) {
			out.push(observed(CATEGORY, rule, "notApplicable", 0, rule));
		} else if (leftCount === rightCount) {
			out.push(observed(CATEGORY, rule, "match", 1, rule, leftPlace !== undefined || rightPlace !== undefined ? { a: leftPlace, b: rightPlace } : undefined));
		} else if (leftCount > rightCount) {
			out.push(observed(CATEGORY, rule, "mismatch", 0, rule, leftPlace !== undefined ? { a: leftPlace } : rightPlace !== undefined ? { b: rightPlace } : undefined));
		} else {
			out.push(observed(CATEGORY, rule, "mismatch", 0, rule, rightPlace !== undefined ? { b: rightPlace } : leftPlace !== undefined ? { a: leftPlace } : undefined));
		}
	}

	return out;
};

export { matchA11y };
