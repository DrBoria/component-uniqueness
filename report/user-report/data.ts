"use strict";

// ── THE PAGE'S SOURCE: engine verdicts → the document the overview renders ──
//
// `writeReports` hands over exactly what the build stored (`verdictsOf(...)` plus
// the run's counters), and the catalog on disk is that same result flattened for
// a reader. The PAGE needs one thing the catalog no longer carries: the two
// component ENTITIES behind a pair — their DOM tree and their framework facts —
// because the diff gutter, the semantic links and the two snapshot boards are
// built from them, not from names.
//
// The engine keeps those entities on `matches[].app/canon`, on `dropped[]` and on
// `missingClusters[]`, and the collectors in ./data index them by `path#name`.
// This module is that bridge and nothing else: it collects the entities, then
// hands the result to the page model (./data/collect), which owns every fact the
// React app reads.

import { collectOverviewData as collectPageData } from "./data/collect";

/** One component as the engine keeps it: the identity a finding prints. */
interface EngineSide {
	readonly name?: string | null;
	readonly path?: string | null;
	readonly sourceFile?: string | null;
	readonly line?: number | null;
	readonly endLine?: number | null;
}

/** One verdict: the local component, the canonical it copies, and the decision. */
interface EngineMatch {
	readonly app?: EngineSide | null;
	readonly canon?: EngineSide | null;
	readonly tier?: string | null;
	readonly reason?: string | null;
	readonly decision?: Readonly<Record<string, unknown>> | null;
}

/** A canonical component several local components matched. */
interface EngineCluster {
	readonly name?: string | null;
	readonly canon?: EngineSide | null;
	readonly matches?: readonly EngineMatch[];
}

/** A pair a filter set aside — either the pair itself or a `{ match }` wrapper. */
interface EngineDropped extends EngineMatch {
	readonly match?: EngineMatch;
}

/** The result of a build, as `writeReports` receives it. */
export interface EngineResult {
	readonly matches?: readonly EngineMatch[];
	readonly dropped?: readonly EngineDropped[];
	readonly missingClusters?: readonly EngineCluster[];
	readonly candidates?: readonly EngineSide[];
	readonly parts?: readonly Readonly<Record<string, unknown>>[];
	readonly files?: number;
	readonly canonCount?: number;
	readonly appCount?: number;
}

/** What `writeReports` passes in: the verdicts, the root they are relative to and
 * the resolved options (the page reads the canonical folders and thresholds from it). */
export interface PageInput {
	readonly comp: EngineResult;
	readonly repoRoot: string;
	readonly config?: Readonly<Record<string, unknown>>;
	readonly generatedAt?: string;
}

const keyOf = (side: EngineSide | null | undefined): string => `${side?.path ?? ""}#${side?.name ?? ""}`;

/** Every component entity the verdicts mention, once, in verdict order: the map
 * the page model looks a pair's sides up in. */
const collectCandidates = (result: EngineResult): EngineSide[] => {
	const out: EngineSide[] = [];
	const seen = new Set<string>();
	const add = (side: EngineSide | null | undefined): void => {
		if (!side || !side.path) return;
		const key = keyOf(side);
		if (seen.has(key)) return;
		seen.add(key);
		out.push(side);
	};

	for (const match of result.matches ?? []) {
		add(match.app);
		add(match.canon);
	}
	for (const dropped of result.dropped ?? []) {
		const match = dropped.match ?? dropped;
		add(match.app);
		add(match.canon);
	}
	for (const cluster of result.missingClusters ?? []) {
		add(cluster.canon);
		for (const match of cluster.matches ?? []) {
			add(match.app);
			add(match.canon);
		}
	}
	for (const candidate of result.candidates ?? []) add(candidate);

	return out;
};

/** The page's payload: findings, pairs, groups, folders and the counters. */
const collectOverviewData = (input: PageInput) =>
	collectPageData({
		comp: input.comp,
		repoRoot: input.repoRoot,
		config: input.config ?? {},
		candidates: collectCandidates(input.comp),
		generatedAt: input.generatedAt,
	});

export { collectCandidates, collectOverviewData };
