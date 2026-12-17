"use strict";

// ── MATCHERS · the one registry ─────────────────────────────────────────────
//
// Six matchers, one per category of the engine's vocabulary. Each says WHAT was
// compared (an `Observation[]`); none of them scores, weights, gates or decides.
// The verdict belongs to `@md-code/utils/evidence/scoring` alone.
//
//   structure     the rendered element lists, aligned in document order
//   styles        the declarations of the paired elements, per property family
//   behavior      the authored handlers and the interactivity of the tags
//   accessibility what a screen reader announces
//   framework     child components, passed props and accepted props
//   name          spelling, tokens and the file basename

import type { Observation } from "@md-code/utils/evidence/scoring";

import { matchA11y } from "./a11y";
import { matchBehavior } from "./behavior";
import { matchFramework } from "./framework/react";
import { matchStructure, matchName } from "./structure";
import { matchStyles } from "./styles";
import { sharedUsages, usageKey, usageLabel, withoutUsages } from "@md-code/component-uniqueness/normalizer/usage";
import type { CorpusComponent, Pair } from "@md-code/component-uniqueness/filter";

/** Every observation one pair produces, in no particular order. */
const observationsOf = (candidate: CorpusComponent, canon: CorpusComponent, genericTagPartial?: number): Observation[] => [
	...matchStructure(candidate, canon, genericTagPartial),
	...matchStyles(candidate, canon),
	...matchBehavior(candidate, canon),
	...matchA11y(candidate, canon),
	...matchFramework(candidate, canon),
	...matchName(candidate, canon),
];

/** One pair the matchers read: the observations, and the shared declarations they were compared without. */
export interface PairMatch {
	readonly pair: Pair;
	readonly observations: readonly Observation[];
	/** The shared declarations, as readable names. */
	readonly excluded: readonly string[];
	/** Their identity keys, so the page can drop the same nodes from its lanes. */
	readonly excludedKeys: readonly string[];
	/** True when a side had nothing but the shared usage left, so nothing was compared. */
	readonly pruned: boolean;
}

/**
 * ONE pair put to the six matchers, WITHOUT the declarations both sides merely
 * use. A shared usage is a dependency, not a copy: its expanded subtree is
 * removed from both sides before a matcher sees anything.
 */
export const matchPair = (pair: Pair, genericTagPartial?: number): PairMatch => {
	const shared = sharedUsages(pair.app, pair.canon);
	const excluded = [...new Set(shared.map(usageLabel))].sort();
	const excludedKeys = [...new Set(shared.map((identity) => usageKey(identity)).filter((key): key is string => key !== null))].sort();
	const left = shared.length === 0 ? pair.app : withoutUsages(pair.app, shared);
	const right = shared.length === 0 ? pair.canon : withoutUsages(pair.canon, shared);
	const comparable = left !== null && right !== null;

	return {
		pair,
		observations: comparable ? observationsOf(left, right, genericTagPartial) : [],
		excluded,
		excludedKeys,
		pruned: !comparable,
	};
};

/** Every pair the filter let through, put to the matchers in order. */
export const matchPairs = (pairs: readonly Pair[], genericTagPartial?: number): PairMatch[] =>
	pairs.map((pair) => matchPair(pair, genericTagPartial));

export { matchA11y, matchBehavior, matchFramework, matchName, matchStructure, matchStyles, observationsOf };
