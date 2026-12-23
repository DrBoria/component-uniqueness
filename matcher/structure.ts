"use strict";

// packages/component-uniqueness/matcher/structure.ts — the STRUCTURE category
// (§5 "Example 4": the `article`-card vs the div-card; §5.0: closeness is a
// `match` with evidence < 1 — there is no third state).
//
// The element PAIRS the alignment produces (`alignElements`) are ONE pairing
// every matcher reads: structure itself and the styles category — element to
// element, then property to property inside a pair (§5.1). There is no second
// aligner.
//
// What is compared: the rendered element lists (the tags each element wears),
// aligned in document order (§5 step 2 — order-preserving; an element the other
// side cannot accept ends up unpaired and answers as a mismatch). Two rules
// state what the alignment produces:
//
//   dom_tag         exact tag: same tag → match (1.0); a tag only one side has →
//                   mismatch (0.0)
//   <left>~<right>  CLOSE TAGS: a pair the closeness table names (the tags of
//                   the document's example — `article`/`header`/`footer` ↔ `div`
//                   0.7, `figure` ↔ `div` 0.6, `p` ↔ `div` 0.3, `h2` ↔ `div`
//                   0.2) → match with the table's value
//   dom_tree_align  the ratio of paired elements (exact or close) to the larger
//                   list: the tree agreement of the pair
//
// A tagged element consumed by a pairing is GONE — it answers no second time.
// The node lists come from the tap's projection: `nodes` with the tag each
// element wears (a styled wrapper collapses to the tag it names, §2.6 markup row).

import type { Observation, Place } from "@md-code/utils/evidence/scoring";
import { observed, placeOf } from "@md-code/utils/evidence/scoring";
import { tagCloseness } from "@md-code/utils/normalize/markup";
import type { CuTagElement } from "@md-code/component-uniqueness/normalize/tap";

const CATEGORY = "structure";
const RULE_DOM_TAG = "dom_tag";
const RULE_DOM_TREE_ALIGN = "dom_tree_align";

/** The node lists of the two forms: tags, in document order. */
const nodeTagsOf = (forms: readonly { readonly tags: readonly string[] }[]): readonly string[] =>
	forms.flatMap((form) => form.tags);

/** The tag elements of the two forms: one per counted tag, in document order,
 * each with the span of the tag name it was written as (§5.0: the place of the
 * observation). */
const tagElementsOf = (forms: readonly { readonly tagElements: readonly CuTagElement[] }[]): readonly CuTagElement[] =>
	forms.flatMap((form) => form.tagElements);

/** The place of one element, for the `observed` 6th argument. */
const elementPlace = (element: CuTagElement | undefined): Place | undefined => placeOf(element?.origin);

/**
 * The order-preserving alignment of two tag lists (§5 step 2): the DP maximises
 * the count of same-tag pairs; an element pairs with its best counterpart only
 * when the counterpart has the same tag (no similarity floor), and the leftovers
 * of the larger side are unpaired (a mismatch, not an omission).
 */
const alignTags = (
	left: readonly string[],
	right: readonly string[],
): { pairs: number; leftOnly: number; rightOnly: number } => {
	const n = left.length;
	const m = right.length;
	const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i -= 1) {
		for (let j = m - 1; j >= 0; j -= 1) {
			const take = left[i] === right[j] ? 1 + dp[i + 1][j + 1]! : -1;
			dp[i][j] = Math.max(dp[i + 1][j]!, dp[i][j + 1]!, take);
		}
	}
	let pairs = 0;
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		if (left[i] === right[j]) {
			pairs += 1;
			i += 1;
			j += 1;
		} else if (dp[i + 1][j]! >= dp[i][j + 1]!) {
			i += 1;
		} else {
			j += 1;
		}
	}
	// After the walk: unpaired elements are `left.length - pairs` on the left and
	// symmetrically on the right, but the DP walk already counted the larger side.
	return { pairs, leftOnly: Math.max(0, left.length - j), rightOnly: Math.max(0, right.length - j) };
};

/** One aligned pair of elements: the left index and its right counterpart. */
interface ElementPair {
	readonly left: number;
	readonly right: number;
}

/**
 * The element alignment ONE source of truth: equal tags pair first in document
 * order, then an unpaired element pairs with the first unpaired counterpart the
 * closeness table names, then the leftovers pair one-by-one. The pairs are the
 * elements the categories compare pair to pair — structure states each pair as
 * `dom_tag` / `<left>~<right>`, styles compares the declarations inside a pair.
 * `left-only`, `right-only` and `unpaired` report the larger side's leftovers.
 */
const alignElements = (
	left: readonly string[],
	right: readonly string[],
): { pairs: ElementPair[]; leftUsed: Uint8Array; rightUsed: Uint8Array; leftOnly: number; rightOnly: number } => {
	// Typed-array flags: `new Uint8Array(n)` zero-fills in one C step (no per-element
	// closure like `left.map(() => false)`), and the alignment hands the flags back so
	// the caller reads them instead of rebuilding a `Set` from `pairs`.
	const leftUsed = new Uint8Array(left.length);
	const rightUsed = new Uint8Array(right.length);
	const pairs: ElementPair[] = [];
	// Equal tags pair first, in document order.
	for (let i = 0; i < left.length; i += 1) {
		const tag = left[i] ?? "";
		for (let j = 0; j < right.length; j += 1) {
			if (rightUsed[j] === 1 || right[j] !== tag) continue;
			leftUsed[i] = 1;
			rightUsed[j] = 1;
			pairs.push({ left: i, right: j });
			break;
		}
	}
	// Then an unpaired element pairs with the first unpaired counterpart whose tag
	// the closeness table names. An element used once is gone.
	for (let i = 0; i < left.length; i += 1) {
		if (leftUsed[i] === 1) continue;
		const leftTag = left[i] ?? "";
		for (let j = 0; j < right.length; j += 1) {
			if (rightUsed[j] === 1) continue;
			const rightTag = right[j] ?? "";
			if (tagCloseness(leftTag, rightTag) === null) continue;
			leftUsed[i] = 1;
			rightUsed[j] = 1;
			pairs.push({ left: i, right: j });
			break;
		}
	}
	// The leftovers pair one-by-one in document order, even though the table names
	// no closeness: the alignment still pairs them (structure answers a mismatch).
	// Every index stays in document order, so the one-pass filters below replace
	// `left.map((_, index) => index).filter(...)` (two arrays) with one.
	const remainingLeft: number[] = [];
	for (let index = 0; index < left.length; index += 1) if (leftUsed[index] !== 1) remainingLeft.push(index);
	const remainingRight: number[] = [];
	for (let index = 0; index < right.length; index += 1) if (rightUsed[index] !== 1) remainingRight.push(index);
	const remainingPairs = Math.min(remainingLeft.length, remainingRight.length);
	for (let k = 0; k < remainingPairs; k += 1) {
		const leftIndex = remainingLeft[k] ?? 0;
		const rightIndex = remainingRight[k] ?? 0;
		leftUsed[leftIndex] = 1;
		rightUsed[rightIndex] = 1;
		pairs.push({ left: leftIndex, right: rightIndex });
	}
	return {
		pairs,
		leftUsed,
		rightUsed,
		leftOnly: remainingLeft.length - remainingPairs,
		rightOnly: remainingRight.length - remainingPairs,
	};
};

/** The structure comparison of a pair: tag pairs, lone tags and the tree alignment.
 * Every observation carries the places (§5.0) of the elements it judges. */
const matchStructure = (
	leftForms: readonly { readonly tags: readonly string[]; readonly tagElements: readonly CuTagElement[] }[],
	rightForms: readonly { readonly tags: readonly string[]; readonly tagElements: readonly CuTagElement[] }[],
): readonly Observation[] => {
	const left = nodeTagsOf(leftForms);
	const right = nodeTagsOf(rightForms);
	const leftElements = tagElementsOf(leftForms);
	const rightElements = tagElementsOf(rightForms);
	const out: Observation[] = [];

	const alignment = alignElements(left, right);
	// The element tags the closeness table names are re-read here: the alignment
	// states them in document order, structure answers each pair with its own rule
	// name (`dom_tag` for equal tags, `<left>~<right>` for a close pair, mismatch
	// for a leftover pair the table names no closeness for).
	const leftTagOf = (index: number): string => left[index] ?? "";
	const rightTagOf = (index: number): string => right[index] ?? "";
	const closePair = (leftIndex: number, rightIndex: number): string | null => {
		const value = tagCloseness(leftTagOf(leftIndex), rightTagOf(rightIndex));
		return value === null ? null : `${leftTagOf(leftIndex)}~${rightTagOf(rightIndex)}`;
	};

	let paired = 0;
	let firstPair: ElementPair | undefined;
	for (const pair of alignment.pairs) {
		paired += 1;
		if (firstPair === undefined) firstPair = pair;
		const leftElement = leftElements[pair.left];
		const rightElement = rightElements[pair.right];
		const leftTag = leftTagOf(pair.left);
		if (leftTag === rightTagOf(pair.right)) {
			out.push(observed(CATEGORY, RULE_DOM_TAG, "match", 1, leftTag, { a: elementPlace(leftElement), b: elementPlace(rightElement) }));
			continue;
		}
		const rule = closePair(pair.left, pair.right);
		if (rule !== null) {
			out.push(observed(CATEGORY, rule, "match", tagCloseness(leftTag, rightTagOf(pair.right)) ?? 0, `${leftTag}~${rightTagOf(pair.right)}`, { a: elementPlace(leftElement), b: elementPlace(rightElement) }));
			continue;
		}
		// A pair for which the table names no closeness is one mismatch, not two.
		out.push(observed(CATEGORY, RULE_DOM_TAG, "mismatch", 0, `${leftTag}~${rightTagOf(pair.right)}`, { a: elementPlace(leftElement) }));
	}
	// Whatever the larger side still holds has no counterpart: one mismatch each,
	// placed on the element that stands alone. The alignment's own flags answer the
	// lookup — no `Set` rebuilt from `pairs.map(...)`.
	for (let i = 0; i < left.length; i += 1) {
		if (alignment.leftUsed[i] === 1) continue;
		out.push(observed(CATEGORY, RULE_DOM_TAG, "mismatch", 0, leftTagOf(i), { a: elementPlace(leftElements[i]) }));
	}
	for (let j = 0; j < right.length; j += 1) {
		if (alignment.rightUsed[j] === 1) continue;
		out.push(observed(CATEGORY, RULE_DOM_TAG, "mismatch", 0, rightTagOf(j), { b: elementPlace(rightElements[j]) }));
	}

	// dom_tree_align: match with x = paired / larger; mismatch when nothing paired.
	const larger = Math.max(left.length, right.length);
	if (larger > 0) {
		if (paired === 0) {
			const side = left.length >= right.length ? leftElements : rightElements;
			out.push(observed(CATEGORY, RULE_DOM_TREE_ALIGN, "mismatch", 0, "align", { a: elementPlace(side[0]) }));
		} else {
			const pair = firstPair;
			out.push(observed(CATEGORY, RULE_DOM_TREE_ALIGN, "match", paired / larger, "align", pair === undefined ? undefined : { a: elementPlace(leftElements[pair.left]), b: elementPlace(rightElements[pair.right]) }));
		}
	}

	return out;
};

export { alignElements, alignTags, matchStructure };
