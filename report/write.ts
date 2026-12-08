"use strict";

// THE ONE ARTIFACT: the page.
//
// The page is rendered from an IN-MEMORY data object — there is no JSON catalog
// to write, and no folder of ours to fill. `overviewPath` is the only output
// switch: `false`/absent writes nothing, a path writes the page. The page is
// written on EVERY run with a path configured, warm runs included (the warm run
// builds the same object from the index, see `index/warm.ts`).
//
// A page that cannot be rendered is ONE sentence on stderr: the lint result is
// the rule's job, the page is a courtesy.

import { createRequire } from "node:module";

import { pageWriterOf, writeOverview } from "@md-code/eslint-plugin/report";
import { getBundle } from "./user-report/build/bundle";

import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS } from "@md-code/component-uniqueness/decision-maker";
import type { Match } from "@md-code/component-uniqueness/decision-maker";

/** Where the page goes: the root its paths are relative to, and the file itself. */
type ReportConfig = {
	root: string;
	overviewPath: string | null;
};

/** What one run can say about the project, in the shape the page's collector reads. */
type ReportResult = {
	files: number;
	canonCount: number;
	appCount: number;
	/** The decided pairs, with both parsed components — the boards rebuild from them. */
	matches: readonly Match[];
	/** The engine's groups of duplicates: the page's only source of group rows. */
	groups?: readonly unknown[];
	dropped: readonly unknown[];
	missingClusters: readonly unknown[];
	parts: readonly unknown[];
};

/** The collector, required lazily: the rule never loads it. */
type PageCollector = { collectOverviewData: (input: Record<string, unknown>) => unknown };

const lazyRequire = createRequire(__filename);

const loadLayer = (): { data: PageCollector } => ({
	data: lazyRequire("./user-report/data") as PageCollector,
});

/** The tuning the page prints: the engine's own when a pair proves it. */
const tuningOf = (result: ReportResult): Record<string, unknown> => {
	const decision = result.matches[0]?.decision;

	return {
		weights: decision?.weights ?? DEFAULT_WEIGHTS,
		thresholds: decision?.thresholds ?? DEFAULT_THRESHOLDS,
	};
};

/**
 * The page, when a path is configured: collected from the in-memory result and
 * written in pieces by the one page writer every md-code rule uses, then moved
 * into place. A page that cannot be written is one sentence on stderr — the
 * lint result is still the rule's own.
 */
const writePage = (config: ReportConfig, result: ReportResult): string | null => {
	if (!config.overviewPath) return null;
	const { data } = loadLayer();
	const payload = data.collectOverviewData({
		comp: result,
		repoRoot: config.root,
		config: { overviewPath: config.overviewPath, ...tuningOf(result) },
		generatedAt: new Date().toISOString(),
		// There is no catalog any more, and the page must not name one.
		catalogPath: null,
	});

	return writeOverview(config.overviewPath, pageWriterOf({ bundle: getBundle(), title: `Component uniqueness — ${String((payload as { meta?: { repoName?: unknown } }).meta?.repoName ?? "")}`, payloadId: "utils-data" }), payload);
};

/** What one run wrote: the page, or nothing. */
const writeReport = (config: ReportConfig, result: ReportResult): { overviewPath: string | null } => ({
	overviewPath: writePage(config, result),
});

export { writePage, writeReport, type ReportConfig, type ReportResult };
