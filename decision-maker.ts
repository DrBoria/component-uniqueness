"use strict";

// ── THE VERDICT ─────────────────────────────────────────────────────────────
//
// This file owns NO arithmetic and NO rejection. The six matchers say WHAT was
// compared (an `Observation[]`), the generic engine
// (`@md-code/utils/evidence/scoring`) turns that list into similarity, volume,
// confidence and one verdict. What lives here is the domain's reading of the
// answer: the kind of a match and the one sentence a reader sees.
//
// It is handed the pairs the filter let through, already put to the matchers:
// nothing here decides whether a pair deserves a look. There are no tiers, no
// gates, no vetoes and no thresholds of our own: a pair is a match exactly when
// the engine says the score reached the configured cut.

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
import type { CorpusComponent } from "@md-code/component-uniqueness/filter";
import type { PairMatch } from "@md-code/component-uniqueness/matcher";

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

/** One decided application-vs-canonical pair: the match the report reads. */
interface Match {
	app: CorpusComponent;
	canon: CorpusComponent;
	decision: Verdict;
	tier: string | null;
	reason: string;
	kind: string;
}

/**
 * Everything ONE verdict reads from the resolved options: the engine's config
 * plus the one knob that shapes a matcher — the weight of a partial generic-tag
 * match.
 */
interface VerdictConfig {
	readonly scoring: ScoringConfig;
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

/** The one sentence a match carries, everywhere. */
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

/** One matched pair through the engine: the observation list in, the domain's reading out. */
const verdictOf = (matched: PairMatch, config: VerdictConfig): Verdict => {
	const observations: Observation[] = [...matched.observations];
	const answer = decideEvidence(config.scoring, observations);
	const categories = new Map(answer.categories.map((category) => [category.id, category]));
	const kind = matched.pair.app.partial === true ? KIND.DuplicatedPart : KIND.Duplicate;

	return {
		...answer,
		signals: Object.freeze(signalViews(answer)),
		weights: Object.freeze(weightViews(config.scoring)),
		thresholds: Object.freeze({ error: config.scoring.threshold, warn: config.scoring.threshold }),
		kind,
		tier: answer.match ? TIER.Error : null,
		isError: answer.match,
		vetoes: Object.freeze([]),
		excluded: matched.excluded,
		excludedKeys: matched.excludedKeys,
		pruned: matched.pruned,
		reason: matched.pruned
			? prunedSentence(matched.pair.app.name, matched.pair.canon.name, matched.excluded)
			: sentenceOf(matched.pair.app.name, matched.pair.canon.name, kind, answer, categories, matched.excluded),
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

/** The match one matched pair makes, or `null` when the engine's score did not reach the cut. */
const matchOf = (matched: PairMatch, config: VerdictConfig): Match | null => {
	const decision = verdictOf(matched, config);
	if (!decision.match) return null;

	return { app: matched.pair.app, canon: matched.pair.canon, decision, tier: decision.tier, reason: decision.reason, kind: decision.kind };
};

/** One row per unordered pair of names: the better of the two directions. */
const dedupPairs = (matches: readonly Match[]): Match[] => {
	const best = new Map<string, Match>();
	for (const match of matches) {
		const key = [match.app.name, match.canon.name].sort().join("::");
		const previous = best.get(key);
		if (previous === undefined || match.decision.score > previous.decision.score) best.set(key, match);
	}

	return [...best.values()];
};

/**
 * THE MATCHES of one run: the pairs the filter let through, already matched by
 * the six matchers, through the engine. A pair whose score did not reach the cut
 * produces no match; two symmetric directions of one pair produce one row.
 */
export const decisionsOf = (matched: readonly PairMatch[], config: VerdictConfig): Match[] =>
	dedupPairs(matched.map((pair) => matchOf(pair, config)).filter((match): match is Match => match !== null));

export { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, sentenceOf, verdictOf };
export type { Match, SignalView, Verdict, VerdictConfig };
