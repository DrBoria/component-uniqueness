"use strict";

// packages/component-uniqueness/matcher/styles.ts — the STYLES category (§5,
// "Example 1", step 2: the 12 style matches of the pair, each with its own x).
//
// What is compared: the declarations of the two components as the styles codecs
// wrote them (`CanonicalCssDecl[]`). One property of one element per pair:
// declarations pair by property in the order each component wrote them, then the
// VALUES answer — the formulas of §5, not inventions:
//
//   css_numeric   1 − |a − b| / max(a, b)          18px vs 14px → 0.777778
//   css_color     1 − mean |Δchannel| / 255        #f0f0f0 vs #fafafa → 0.960784
//   css_keyword   the same word → match (1.0), else mismatch
//   css_complex   the mean over the five components of the shadow:
//                 0 1px 3px #00000020 vs 0 1px 2px #00000018 → 0.883333
//                 (x/y/blur are closeness; rgb and alpha are one colour closeness)
//
// The value KIND decides the family (§2.4: the grammar answers it, no list of
// names lives here): dimension/percentage/number → css_numeric; hash → css_color;
// keyword → css_keyword; shadow → css_complex. A theme expression or a shape the
// grammar does not type is `unavailable` — it carries no comparable value.
//
// What is paired is ONE ALIGNED PAIR OF ELEMENTS (the structure matcher's own
// alignment, `alignElements`, is the aligner — there is no second one): the
// declarations never leave a pair the alignment made. The correlation key names
// the element and the property — `prop:<element>:<prop>`; the N-th pair of the
// same property on the SAME element is `prop:<element>:<prop>#<N>`. The same
// property on two elements is TWO observations with two keys (§5.1: span.cursor
// `cursor:pointer (idx 0)` and button.cursor `cursor:pointer (idx 1)`). The
// engine decays repetitions of a key, so a second declaration of the same
// property earns its decayed mass instead of a fresh certainty.

import type { Observation, Place } from "@md-code/utils/evidence/scoring";
import { observed, placeOf } from "@md-code/utils/evidence/scoring";
import type { CanonicalCssDecl } from "@md-code/utils/normalize";
import { colorCloseness, numericCloseness, shadowCloseness } from "@md-code/utils/normalize/css";
import type { CuMarkupNode } from "@md-code/component-uniqueness/normalize/tap";
import { alignElements } from "./structure";

/** The place of one declaration, for the `observed` 6th argument. */
const placeOfDecl = (decl: CanonicalCssDecl): Place | undefined => placeOf(decl.origin);

const CATEGORY = "styles";
const RULE_NUMERIC = "css_numeric";
const RULE_COLOR = "css_color";
const RULE_KEYWORD = "css_keyword";
const RULE_COMPLEX = "css_complex";

/** The rule a declaration's value belongs to, from the grammar's kind (§2.4). */
const ruleOfDecl = (decl: CanonicalCssDecl): string | null => {
	switch (decl.kind) {
		case "dimension":
		case "percentage":
		case "number":
			return RULE_NUMERIC;
		case "hash":
			return RULE_COLOR;
		case "keyword":
			return RULE_KEYWORD;
		case "shadow":
			return RULE_COMPLEX;
		default:
			return null;
	}
};

/** The value closeness of one pair, or null when the pair carries no comparable value. */
const closenessOf = (a: CanonicalCssDecl, b: CanonicalCssDecl): number | null => {
	const kind = a.kind;
	if (a.isThemeExpr || b.isThemeExpr) return null;
	if (kind !== b.kind) return null;
	switch (kind) {
		case "dimension":
		case "percentage":
		case "number": {
			const left = a.canonicalNumeric;
			const right = b.canonicalNumeric;
			// A declaration whose number is NaN or Infinity carries no comparable number:
			// the matcher answers with the same `unavailable` it gives a null.
			if (left === null || right === null) return null;
			if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
			return numericCloseness(left, right);
		}
		case "hash": {
			const left = a.canonicalHex;
			const right = b.canonicalHex;

			return left === null || right === null ? null : colorCloseness(left, right);
		}
		case "keyword": {
			const left = a.rawText.trim().toLowerCase();
			const right = b.rawText.trim().toLowerCase();

			return left === right ? 1 : 0;
		}
		case "shadow":
			return shadowCloseness(a.rawText.trim(), b.rawText.trim());
		default:
			return null;
	}
};

/** One pair of declarations: both sides wrote a value, now they are compared. */
interface DeclPair {
	readonly left: CanonicalCssDecl;
	readonly right: CanonicalCssDecl;
}

/** The declarations paired by property, in the order each side wrote them. */
const pairDecls = (left: readonly CanonicalCssDecl[], right: readonly CanonicalCssDecl[]): DeclPair[] => {
	const pending = new Map<string, CanonicalCssDecl[]>();
	for (const decl of left) {
		const list = pending.get(decl.prop);
		if (list) list.push(decl);
		else pending.set(decl.prop, [decl]);
	}
	const out: DeclPair[] = [];
	for (const decl of right) {
		const list = pending.get(decl.prop);
		if (list === undefined || list.length === 0) continue;
		out.push({ left: list.shift() as CanonicalCssDecl, right: decl });
	}

	return out;
};

/** One element as its declarations live on it: the tag and the declarations it wrote. */
interface StyledElement {
	readonly tag: string;
	readonly decls: readonly CanonicalCssDecl[];
}

/**
 * The styled elements of ONE form, flattened in document order: an element carries
 * the declarations the tap attached to it (`CuMarkupNode.decls`). The markup is the
 * ONLY source of elements — a declaration of the file belongs to an element, never
 * to a record-wide pool.
 */
const styledElementsOf = (form: readonly {
	readonly markup: readonly CuMarkupNode[];
}[]): readonly StyledElement[] => {
	const out: StyledElement[] = [];
	const walk = (node: CuMarkupNode): void => {
		const decls = node.decls ?? [];
		if (decls.length > 0) out.push({ tag: node.writtenTag ?? node.tag, decls });
		for (const child of node.children) walk(child);
	};
	for (const root of form.flatMap((entry) => entry.markup)) walk(root);

	return out;
};

/**
 * One observation per pair and per lone declaration; the engine scores, this only states.
 * Declarations pair INSIDE one aligned pair of elements: an element's property pairs with
 * the same property of ITS OWN counterpart. The correlation key names the property compared.
 */
const matchStyles = (
	leftForms: readonly {
		readonly markup: readonly CuMarkupNode[];
		readonly styleDecls: readonly CanonicalCssDecl[];
	}[],
	rightForms: readonly {
		readonly markup: readonly CuMarkupNode[];
		readonly styleDecls: readonly CanonicalCssDecl[];
	}[],
): readonly Observation[] => {
	const left = styledElementsOf(leftForms);
	const right = styledElementsOf(rightForms);
	const alignment = alignElements(left.map((element) => element.tag), right.map((element) => element.tag));
	const out: Observation[] = [];
	for (const pair of alignment.pairs) {
		const leftElement = left[pair.left];
		const rightElement = right[pair.right];
		if (leftElement === undefined || rightElement === undefined) continue;
		for (const declPair of pairDecls(leftElement.decls, rightElement.decls)) {
			const rule = ruleOfDecl(declPair.left);
			if (rule === null) continue;
			const key = declPair.left.prop;
			const closenessValue = closenessOf(declPair.left, declPair.right);
			if (closenessValue === null) {
				out.push(observed(CATEGORY, rule, "unavailable", 0, key));
				continue;
			}
			const state = closenessValue === 0 ? "mismatch" : "match";
			out.push(observed(CATEGORY, rule, state, closenessValue, key, { a: placeOfDecl(declPair.left), b: placeOfDecl(declPair.right) }));
		}
	}

	return out;
};

export { matchStyles };
