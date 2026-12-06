"use strict";

// ── THE VERDICT ─────────────────────────────────────────────────────────────
//
// This file owns NO arithmetic. The six matchers say WHAT was compared (an
// `Observation[]`), the generic engine (`@md-code/utils/evidence/scoring`) turns
// that list into similarity, volume, confidence and one verdict. What lives here
// is the domain's reading of the answer: the kind of finding and the one
// sentence a reader sees.
//
// There are no tiers, no gates, no vetoes and no thresholds of our own: a pair is
// a finding exactly when the engine says the score reached the configured cut.

import { decide as decideEvidence } from "@md-code/utils/evidence/scoring";
import type { CategoryScore, Decision, Observation, ScoringConfig } from "@md-code/utils/evidence/scoring";

import {
	CATEGORY,
	CATEGORY_SIGNAL,
	EXCLUDED_USAGE,
	KIND,
	TIER,
} from "@md-code/component-uniqueness/constants";
import { CATEGORIES, THRESHOLD } from "@md-code/component-uniqueness/config/defaults";
import { observationsOf } from "@md-code/component-uniqueness/matcher";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalize/candidate";
import { sharedUsages, usageKey, usageLabel, withoutUsages } from "@md-code/component-uniqueness/normalize/usage";

/** One signal as the report layer reads it: the category score and its evidence. */
interface SignalView {
	readonly score: number;
	/** How many valid observations the engine compared for this category. */
	readonly n: number;
	readonly applicable: boolean;
	readonly evidence: Readonly<Record<string, number>>;
}

/** What the engine answered, plus the domain's reading of it. */
interface Verdict extends Decision {
	readonly signals: Readonly<Record<string, SignalView>>;
	readonly weights: Readonly<Record<string, number>>;
	readonly thresholds: Readonly<{ error: number; warn: number }>;
	readonly kind: string;
	readonly tier: string | null;
	readonly isError: boolean;
	readonly vetoes: readonly string[];
	readonly reason: string;
	/** The shared declarations this verdict was compared WITHOUT, as readable names. */
	readonly excluded: readonly string[];
	/** Their identity keys, so the page can drop the same nodes from its lanes. */
	readonly excludedKeys: readonly string[];
	/** True when a side had nothing but the shared usage left, so nothing was compared. */
	readonly pruned: boolean;
}

/** One decided application-vs-canonical pair. */
interface Match {
	app: ComponentRecord;
	canon: ComponentRecord;
	decision: Verdict;
	tier: string | null;
	reason: string;
	kind: string;
}

/**
 * Everything ONE verdict reads from the resolved options: the engine's config
 * plus the two knobs that shape it — the weight of a partial generic-tag match
 * and the owner count that turns duplicates into a group.
 */
interface VerdictConfig {
	readonly scoring: ScoringConfig;
	readonly genericTagPartial: number;
}

/** The categories in the order the sentence reads them. */
const CATEGORY_ORDER: readonly string[] = Object.freeze([
	CATEGORY.Structure,
	CATEGORY.Styles,
	CATEGORY.Behavior,
	CATEGORY.Accessibility,
	CATEGORY.Framework,
	CATEGORY.Name,
]);

const tick = (value: number): string => value.toFixed(2);

/** `structure 0.80, styles 0.00, …` — the category scores of the sentence. */
const categoryText = (categories: ReadonlyMap<string, CategoryScore>): string =>
	CATEGORY_ORDER.map((id) => `${id} ${tick(categories.get(id)?.score ?? 0)}`).join(", ");

/** The one sentence a finding carries, everywhere. */
const sentenceOf = (
	app: string,
	canon: string,
	kind: string,
	decision: Decision,
	categories: ReadonlyMap<string, CategoryScore>,
	excluded: readonly string[] = [],
): string => {
	const repeat = kind === KIND.DuplicatedPart ? "repeats a block of" : "repeats";
	const base = `\`${app}\` ${repeat} \`${canon}\` — score ${tick(decision.score)} (${categoryText(categories)})`;

	return excluded.length === 0 ? base : `${base}${EXCLUDED_USAGE.Sentence}${excluded.join(", ")}`;
};

/** The sentence of a pair that had nothing but the shared usage left to compare. */
const prunedSentence = (app: string, canon: string, excluded: readonly string[]): string =>
	`\`${app}\` and \`${canon}\` share only the usage of ${excluded.join(", ")} — ${EXCLUDED_USAGE.Pruned}`;

const signalViews = (decision: Decision): Record<string, SignalView> =>
	Object.fromEntries(
		decision.categories.map((category) => [
			CATEGORY_SIGNAL[category.id] ?? category.id,
			Object.freeze({
				score: category.score,
				n: category.n,
				applicable: category.scoreWeightTotal > 0,
				evidence: Object.freeze({ observations: category.n, weight: category.scoreWeightTotal }),
			}),
		]),
	);

const weightViews = (config: ScoringConfig): Record<string, number> =>
	Object.fromEntries(
		Object.entries(config.categories).map(([id, category]) => [CATEGORY_SIGNAL[id] ?? id, category.weight]),
	);

/**
 * ONE pair put to the engine, WITHOUT the declarations both sides merely use.
 * A shared usage is a dependency, not a copy: its expanded subtree is removed
 * from both sides before the six matchers see anything.
 */
const verdictOf = (candidate: ComponentRecord, canon: ComponentRecord, config: VerdictConfig): Verdict => {
	const shared = sharedUsages(candidate, canon);
	const excluded = [...new Set(shared.map(usageLabel))].sort();
	const excludedKeys = [...new Set(shared.map((identity) => usageKey(identity)).filter((key): key is string => key !== null))].sort();
	const left = shared.length === 0 ? candidate : withoutUsages(candidate, shared);
	const right = shared.length === 0 ? canon : withoutUsages(canon, shared);
	const comparable = left !== null && right !== null;
	const pruned = !comparable;
	const observations: Observation[] = comparable ? observationsOf(left, right, config.genericTagPartial) : [];
	const answer = decideEvidence(config.scoring, observations);
	const categories = new Map(answer.categories.map((category) => [category.id, category]));
	const kind = candidate.partial === true ? KIND.DuplicatedPart : KIND.Duplicate;

	return {
		...answer,
		signals: Object.freeze(signalViews(answer)),
		weights: Object.freeze(weightViews(config.scoring)),
		thresholds: Object.freeze({ error: config.scoring.threshold, warn: config.scoring.threshold }),
		kind,
		tier: answer.match ? TIER.Error : null,
		isError: answer.match,
		vetoes: Object.freeze([]),
		excluded: Object.freeze(excluded),
		excludedKeys: Object.freeze(excludedKeys),
		pruned,
		reason: pruned
			? prunedSentence(candidate.name, canon.name, excluded)
			: sentenceOf(candidate.name, canon.name, kind, answer, categories, excluded),
	};
};

/** The report layer's per-signal defaults, derived from the ONE scoring config. */
const DEFAULT_WEIGHTS: Readonly<Record<string, number>> = Object.freeze(
	Object.fromEntries(Object.entries(CATEGORIES).map(([id, category]) => [CATEGORY_SIGNAL[id] ?? id, category.weight])),
);
const DEFAULT_THRESHOLDS: Readonly<{ error: number; warn: number }> = Object.freeze({
	error: THRESHOLD,
	warn: THRESHOLD,
});

export { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, sentenceOf, verdictOf };
export type { Match, SignalView, Verdict, VerdictConfig };
