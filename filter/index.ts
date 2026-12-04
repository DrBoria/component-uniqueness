"use strict";

// THE VERDICT PIPELINE around the matcher: the four filters that know why two
// similar components are NOT a finding, the one-finding-per-pair cut, and the
// cap on "worth a look" noise. The engine decides HOW similar two components
// are; this module decides which of those decisions reach a reader.

import * as dropChildElement from "@md-code/component-uniqueness/filter/child-element";
import { findMissingComponents } from "@md-code/component-uniqueness/filter/missing-component";
import * as dropNoStructure from "@md-code/component-uniqueness/filter/no-structure";
import * as dropSameImport from "@md-code/component-uniqueness/filter/same-import";
import * as dropUsages from "@md-code/component-uniqueness/filter/usages";
import { inComponentsFolder } from "@md-code/component-uniqueness/config/paths";

const FILTERS = [dropUsages, dropChildElement, dropNoStructure, dropSameImport];
const FANOUT_CAP = 2;
const MIN_CLUSTER = 3;

const applyFilters = (matches) => {
	const kept = [];
	const dropped = [];
	for (const match of matches) {
		let hit = null;
		for (const filter of FILTERS) {
			const reason = filter.test(match);
			if (reason) {
				hit = { match, filter: filter.name, reason };
				break;
			}
		}
		if (hit === null) kept.push(match);
		else dropped.push(hit);
	}

	return { kept, dropped };
};

/** One finding per (candidate, canonical) pair: the better of the two directions. */
const dedupPairs = (matches) => {
	const best = new Map();
	for (const match of matches) {
		const key = [match.app.name, match.canon.name].sort().join("::");
		const prev = best.get(key);
		if (prev === undefined || match.decision.confidence > prev.decision.confidence) best.set(key, match);
	}

	return [...best.values()];
};

/** At most FANOUT_CAP "worth a look" canons per candidate: a wall of near-misses
 * is not a finding, it is noise. */
const capSimilarFanout = (matches) => {
	const keep = new Set(matches.filter((match) => match.decision.tier !== "warn"));
	const byApp = new Map();
	for (const match of matches) {
		if (match.decision.tier !== "warn") continue;
		byApp.set(match.app.name, [...(byApp.get(match.app.name) ?? []), match]);
	}
	for (const group of byApp.values()) {
		group.sort((a, b) => b.decision.confidence - a.decision.confidence || a.canon.name.localeCompare(b.canon.name));
		for (const match of group.slice(0, FANOUT_CAP)) keep.add(match);
	}

	return [...keep];
};

/** THE VERDICTS of one corpus: filter → dedup → fan-out → clusters. `compare` is
 * `comparePairs` from the workflow, passed in so this module owns no engine call.
 * A pair whose CANDIDATE lives in a shared folder is a layer comparison; a pair from
 * app code is the material for "this canonical is copied in N places" clusters. */
const verdictsOf = (entities, features, compare, folders = []) => {
	const { kept, dropped } = applyFilters(compare(entities, features));
	const deduped = dedupPairs(kept);
	const inLayer = (match) => inComponentsFolder(match.app.path, folders);
	const layerMatches = capSimilarFanout(deduped.filter(inLayer));
	const appMatches = capSimilarFanout(deduped.filter((match) => !inLayer(match)));
	const { clusters, remaining } = findMissingComponents(appMatches, { minCluster: MIN_CLUSTER });

	return { matches: [...remaining, ...layerMatches], dropped, missingClusters: clusters };
};

export { applyFilters, capSimilarFanout, dedupPairs, verdictsOf };
