"use strict";

// packages/component-uniqueness/matcher/run.ts — CU match worker entry point.

import type { Observation } from "@md-code/utils/evidence/scoring";
import type { CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";
import { matchStructure } from "./structure";
import { matchStyles } from "./styles";
import { matchFramework } from "./framework";
import { matchA11y } from "./a11y";
import { matchBehavior } from "./behavior";

/**
 * One pair's CU chunk, as the worker receives it: the two component records of
 * the pair — each ONE record carrying the tags, nodes AND every declaration the
 * file wrote (the tap's `styleDecls` projection), so every category reads its
 * own field off the single record. For a pair the same-import filter cut, the
 * chunk already CARRIES its two cut forms (`plugin.ts` `sameImportPairsOf` →
 * `cutPairForms`): the match worker takes a chunk as-is when `formA`/`formB`
 * are on it, so the stored full form is never decoded. A cut form holds the
 * usage wrapper of the shared component with no expanded children — the
 * framework category still sees the usage; the other categories see only what
 * the record owns.
 */
export interface MatchPairInput {
	readonly recordA: number;
	readonly recordB: number;
	/** The Stream 1 form of record A, already decoded by the caller (`stream.readBlob`). */
	readonly formA: CuRecordForm;
	/** The Stream 1 form of record B, already decoded by the caller (`stream.readBlob`). */
	readonly formB: CuRecordForm;
}

/** One pair's result: the two ids and the observations the categories carried out. */
export interface MatchPairResult {
	readonly recordA: number;
	readonly recordB: number;
	readonly observations: readonly Observation[];
}

/** The CU match worker entry: run all categories over each pair, merge the observations. */
const runCuMatcher = (chunks: readonly MatchPairInput[]): readonly MatchPairResult[] => {
	const out: MatchPairResult[] = [];

	for (const chunk of chunks) {
		const observations: Observation[] = [
			...matchStructure([{ tags: chunk.formA.tags, tagElements: chunk.formA.tagElements }], [{ tags: chunk.formB.tags, tagElements: chunk.formB.tagElements }]),
			...matchStyles([{ markup: chunk.formA.markup, styleDecls: chunk.formA.styleDecls }], [{ markup: chunk.formB.markup, styleDecls: chunk.formB.styleDecls }]),
			...matchFramework([chunk.formA], [chunk.formB]),
			...matchA11y([chunk.formA], [chunk.formB]),
			...matchBehavior([chunk.formA], [chunk.formB]),
		];

		out.push({ recordA: chunk.recordA, recordB: chunk.recordB, observations });
	}

	return out;
};

export { runCuMatcher };
