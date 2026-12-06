"use strict";

// THE VERDICT PIPELINE around the matchers: the filters that express the user's
// INTENT (a composition and a usage are not copies; two files declared known
// duplicates excuse each other), the one-finding-per-pair cut, and the grouping
// of a canonical duplicated by three or more owners.
//
// No filter here is a hidden threshold: each one answers a question about what
// the two components ARE, never how similar they look.

import * as dropSameImport from "@md-code/component-uniqueness/filter/same-import";
import * as dropUsages from "@md-code/component-uniqueness/filter/usages";
import { isKnownDuplicate } from "@md-code/component-uniqueness/filter/known-duplicates";
import type { Match } from "@md-code/component-uniqueness/decision-maker";

const FILTERS = [dropUsages, dropSameImport];

interface Dropped {
	match: Match;
	filter: string;
	reason: string;
}

const knownTest = (match: Match, knownDuplicates: readonly string[]): string | null =>
	isKnownDuplicate(match.app.path, match.canon.path, knownDuplicates)
		? `${match.app.path} and ${match.canon.path} are declared known duplicates`
		: null;

const applyFilters = (matches: readonly Match[], knownDuplicates: readonly string[] = []): { kept: Match[]; dropped: Dropped[] } => {
	const kept: Match[] = [];
	const dropped: Dropped[] = [];
	for (const match of matches) {
		let hit: { filter: string; reason: string } | null = null;
		for (const filter of FILTERS) {
			const reason: string | null = filter.test(match);
			if (reason) {
				hit = { filter: filter.name, reason };
				break;
			}
		}
		const known = hit === null ? knownTest(match, knownDuplicates) : null;
		if (hit !== null) dropped.push({ match, filter: hit.filter, reason: hit.reason });
		else if (known !== null) dropped.push({ match, filter: "known-duplicate", reason: known });
		else kept.push(match);
	}

	return { kept, dropped };
};

/** One finding per (candidate, canonical) pair: the better of the two directions. */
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
 * THE VERDICTS of one corpus: filter → dedup. A group of duplicates is not a
 * kind of verdict: it is the shared component rule over the duplicate pairs,
 * built by the worker and stored beside them. `compare` is the pair loop from
 * the workflow, passed in so this module owns no engine call.
 */
const verdictsOf = (
	entities: readonly unknown[],
	features: readonly unknown[],
	compare: (entities: readonly unknown[], features: readonly unknown[]) => Match[],
	knownDuplicates: readonly string[] = [],
) => {
	const { kept, dropped } = applyFilters(compare(entities, features), knownDuplicates);
	const matches = dedupPairs(kept);

	return { matches, dropped, missingClusters: [] };
};

export { applyFilters, dedupPairs, verdictsOf };
export type { Dropped };
