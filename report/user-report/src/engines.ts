// The two things this report's pair screen cannot get from the section: the
// snapshot ENGINE (five columns, the rendered tree and what a screen reader
// announces) and the comparator the styles board compares declarations with.
//
// The comparator is handed in through the context, not a separate prop: the
// section may depend on `@md-code/components` only.

import { buildPairBoard } from "@md-code/sections/report";
import type { PairEngine } from "@md-code/sections/report";
import { snapshotLanes } from "@md-code/sections/report/pair-snapshot";
import type { SnapshotDeps } from "@md-code/sections/report/pair-snapshot";
import { compareCss } from "@md-code/component-uniqueness/report/css-comparison";
import { tokenOverlap } from "@md-code/utils/text/fuzzy";

/**
 * The pair engine: ONE entry. Every mode whose pair carries the compared
 * observations (`pair.analysis[mode].rows`) is the five-column observation
 * board with one lane per counted observation — and `not compared` when the
 * decision compared nothing. A pair without that analysis falls back to the
 * two-column board of the signal's own link table.
 */
export const engine: PairEngine = {
        lanes: (pair, mode, context) => snapshotLanes?.(pair, mode, context) ?? buildPairBoard(pair, mode, context),
};

/** The matcher rules the snapshot board cannot own. */
// The word overlap of two text values (`@md-code/utils/text`): the styles board
// names the similarity it may read for a value pair and does not score with it.
export const snapshotDeps: SnapshotDeps = { compareCss, similarity: tokenOverlap };

/** What this report calls the console block: its pairs are components, not functions. */
export const CLI_NOTE = "what the terminal prints for this pair";
