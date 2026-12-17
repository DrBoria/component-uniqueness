"use strict";

// ── STRUCTURE: the two rendered element lists, aligned in document order ────
//
// The alignment is the order-preserving one the tool always used, with the two
// hidden cuts removed: no minimum similarity (an element whose best counterpart
// is weak is a weak PAIR, not an invisible one) and no coverage floor. Every
// element of the larger side ends up paired with its best counterpart, or
// unpaired — and an unpaired element is a mismatch, never a silent omission.
//
// The alignment produces no score of its own. It decides WHICH elements are
// compared; the three structure rules then state, one observation per item, what
// the engine reads.

import type { Observation } from "@md-code/utils/evidence/scoring";

import * as path from "node:path";

import { CATEGORY, EVIDENCE_STATE, GENERIC_NAME_WORDS, RULE } from "@md-code/component-uniqueness/constants";
import { GENERIC_TAG_PARTIAL } from "@md-code/component-uniqueness/config/defaults";
import { GENERIC_CONTAINER_TAGS, tagAffinity } from "@md-code/component-uniqueness/normalizer/dom";
import { pascalWords } from "@md-code/component-uniqueness/normalizer/words";
import type { ComponentRecord, DomNode } from "@md-code/component-uniqueness/normalizer/candidate";
import type { CorpusComponent } from "@md-code/component-uniqueness/filter";

/** One element of the left list and the element of the right list it corresponds to. */
interface ElementPair {
	readonly left: DomNode;
	readonly right: DomNode;
	readonly index: number;
}

interface Alignment {
	readonly pairs: readonly ElementPair[];
	readonly leftOnly: readonly number[];
	readonly rightOnly: readonly number[];
}

const textOf = (node: DomNode): string => String(node.text ?? "").trim().toLowerCase();
const tagOf = (node: DomNode): string => String(node.tag ?? "").toLowerCase();

/** True when the tags are the same element (a known synonym pair counts as the same). */
const sameTag = (left: DomNode, right: DomNode): boolean => tagAffinity(tagOf(left), tagOf(right)) === 1;

/** True when both tags are generic containers of DIFFERENT names. */
const genericPair = (left: DomNode, right: DomNode): boolean => {
	const a = tagOf(left);
	const b = tagOf(right);

	return a !== b && GENERIC_CONTAINER_TAGS.has(a) && GENERIC_CONTAINER_TAGS.has(b);
};

/**
 * How much an element is worth pairing with another: 0 means "no counterpart".
 * Used ONLY to choose the alignment; the states are stated by the rules below.
 */
const pairWeight = (left: DomNode, right: DomNode): number => {
	const affinity = tagAffinity(tagOf(left), tagOf(right));
	if (affinity === 0) return 0;
	const a = textOf(left);
	const b = textOf(right);
	if (a && b) return affinity * (a === b ? 1 : 0.4);

	return affinity;
};

/**
 * The order-preserving alignment of two element lists: the DP maximises the sum
 * of `pairWeight`, and a pair is taken only when it has a counterpart at all
 * (weight > 0) — there is no similarity floor above that.
 */
const alignElements = (left: readonly DomNode[], right: readonly DomNode[]): Alignment => {
	const n = left.length;
	const m = right.length;
	const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i -= 1) {
		for (let j = m - 1; j >= 0; j -= 1) {
			const weight = pairWeight(left[i], right[j]);
			const take = weight > 0 ? weight + dp[i + 1][j + 1] : -1;
			dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1], take);
		}
	}
	const pairs: ElementPair[] = [];
	const leftOnly: number[] = [];
	const rightOnly: number[] = [];
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		const weight = pairWeight(left[i], right[j]);
		if (weight > 0 && Math.abs(dp[i][j] - (weight + dp[i + 1][j + 1])) < 1e-9) {
			pairs.push({ left: left[i], right: right[j], index: pairs.length });
			i += 1;
			j += 1;
		} else if (dp[i + 1][j] >= dp[i][j + 1]) {
			leftOnly.push(i);
			i += 1;
		} else {
			rightOnly.push(j);
			j += 1;
		}
	}
	for (; i < n; i += 1) leftOnly.push(i);
	for (; j < m; j += 1) rightOnly.push(j);

	return { pairs, leftOnly, rightOnly };
};

/** The alignment of two rendered trees: what the structure and styles rules share. */
const alignmentOf = (candidate: ComponentRecord, canon: ComponentRecord): Alignment =>
	alignElements(candidate.structure ?? [], canon.structure ?? []);

const observation = (rule: string, state: string, key: string, x?: number): Observation => {
	const value = x === undefined ? (state === EVIDENCE_STATE.Match ? 1 : 0) : x;

	return { category: CATEGORY.Structure, rule, state: state as Observation["state"], correlationKey: key, x: value };
};

/** The tag states of the structure category, one per paired or unpaired element. */
const matchStructure = (
	candidate: ComponentRecord,
	canon: ComponentRecord,
	genericTagPartial: number = GENERIC_TAG_PARTIAL,
): Observation[] => {
	const left = candidate.structure ?? [];
	const right = canon.structure ?? [];
	const out: Observation[] = [];
	const alignment = alignElements(left, right);

	for (const pair of alignment.pairs) {
		const key = `element:${pair.index}`;
		const same = sameTag(pair.left, pair.right);
		if (same) out.push(observation(RULE.ElementTag, EVIDENCE_STATE.Match, key));
		else if (genericPair(pair.left, pair.right)) out.push(observation(RULE.ElementTag, EVIDENCE_STATE.Partial, key, genericTagPartial));
		else out.push(observation(RULE.ElementTag, EVIDENCE_STATE.Mismatch, key));

		const a = textOf(pair.left);
		const b = textOf(pair.right);
		if (a || b) {
			out.push(
				observation(RULE.ElementText, a === b ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch, key),
			);
		}
	}
	for (const index of alignment.leftOnly) out.push(observation(RULE.ElementTag, EVIDENCE_STATE.Mismatch, `left:${index}`));
	for (const index of alignment.rightOnly) out.push(observation(RULE.ElementTag, EVIDENCE_STATE.Mismatch, `right:${index}`));

	const larger = Math.max(left.length, right.length);
	if (larger > 0) {
		const x = Math.min(left.length, right.length) / larger;
		out.push(observation(RULE.ElementCount, EVIDENCE_STATE.Partial, "count", x));
	}

	return out;
};

// ── NAME: the declaration name and the file basename ────────────────────────
//
// Three observations, no short-circuit: how close the SPELLING is (a graded partial),
// which meaningful TOKENS the names share (generic words such as `button` or
// `card` carry no evidence, so they are removed first), and whether one side's
// file basename spells the other side's declaration name.

const GENERIC: ReadonlySet<string> = new Set(GENERIC_NAME_WORDS);

/** The name as one lower-cased string, its words joined: `PrimaryButton` → `primarybutton`. */
const spellingOf = (name: string): string =>
	pascalWords(name)
		.map((word) => word.toLowerCase())
		.join("");

const levenshtein = (a: string, b: string): number => {
	const rows: number[] = Array.from({ length: b.length + 1 }, (_, index) => index);
	for (let i = 1; i <= a.length; i += 1) {
		let previous = rows[0];
		rows[0] = i;
		for (let j = 1; j <= b.length; j += 1) {
			const current = rows[j];
			rows[j] = Math.min(rows[j] + 1, rows[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
			previous = current;
		}
	}

	return rows[b.length];
};

/** The meaningful words of a name: lower-cased, singularised, generic words removed. */
const tokensOf = (name: string): Set<string> =>
	new Set(
		pascalWords(name)
			.map((word) => {
				const lowered = word.toLowerCase();

				return lowered.length > 3 && lowered.endsWith("s") && !lowered.endsWith("ss") ? lowered.slice(0, -1) : lowered;
			})
			.filter((word) => word.length > 0 && !GENERIC.has(word)),
	);

const kebabToPascal = (value: string): string =>
	value
		.split(/[-_ ]+/)
		.filter(Boolean)
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join("");

const fileBasename = (file: string): string => kebabToPascal(path.basename(file, path.extname(file)));

const scored = (rule: string, matched: boolean, key: string): Observation => ({
	category: CATEGORY.Name,
	rule,
	state: matched ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch,
	x: matched ? 1 : 0,
	correlationKey: key,
});

const spellingObservation = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const a = spellingOf(candidate.name);
	const b = spellingOf(canon.name);
	if (!a || !b) return [];
	const longest = Math.max(a.length, b.length);
	const x = longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
	if (x >= 1) return [scored(RULE.Spelling, true, "name")];

	return [{ category: CATEGORY.Name, rule: RULE.Spelling, state: EVIDENCE_STATE.Partial, x, correlationKey: "name" }];
};

const tokenObservations = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const a = tokensOf(candidate.name);
	const b = tokensOf(canon.name);

	return [...new Set([...a, ...b])].map((word) => scored(RULE.Token, a.has(word) && b.has(word), `name:${word}`));
};

const basenameObservation = (candidate: CorpusComponent, canon: CorpusComponent): Observation[] => {
	const matched = fileBasename(candidate.path) === canon.name || fileBasename(canon.path) === candidate.name;

	return [scored(RULE.FileBasename, matched, "file")];
};

/** Spelling, tokens and the file basename of one pair. */
const matchName = (candidate: CorpusComponent, canon: CorpusComponent): Observation[] => [
	...spellingObservation(candidate, canon),
	...tokenObservations(candidate, canon),
	...basenameObservation(candidate, canon),
];

export { alignElements, alignmentOf, matchName, matchStructure };
export type { Alignment, ElementPair };
