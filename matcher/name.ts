"use strict";

// ── NAME: the declaration name and the file basename ────────────────────────
//
// Three facts, no short-circuit: how close the SPELLING is (a graded partial),
// which meaningful TOKENS the names share (generic words such as `button` or
// `card` carry no evidence, so they are removed first), and whether one side's
// file basename spells the other side's declaration name.

import * as path from "node:path";

import type { Observation } from "@md-code/utils/evidence/scoring";

import { CATEGORY, EVIDENCE_STATE, GENERIC_NAME_WORDS, RULE } from "@md-code/component-uniqueness/constants";
import { pascalWords } from "@md-code/component-uniqueness/normalize/words";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalize/candidate";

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

const basenameObservation = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const matched = fileBasename(candidate.path) === canon.name || fileBasename(canon.path) === candidate.name;

	return [scored(RULE.FileBasename, matched, "file")];
};

/** Spelling, tokens and the file basename of one pair. */
const matchName = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => [
	...spellingObservation(candidate, canon),
	...tokenObservations(candidate, canon),
	...basenameObservation(candidate, canon),
];

export { matchName };
