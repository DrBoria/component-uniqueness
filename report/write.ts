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

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

import { ensureDir } from "@md-code/utils/fs";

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

/** The collector and the writer, required lazily: the rule never loads them. */
type PageCollector = { collectOverviewData: (input: Record<string, unknown>) => unknown };
type PageWriter = { writeOverview: (data: unknown, file: string) => unknown };

const lazyRequire = createRequire(__filename);

const loadLayer = (): { data: PageCollector; page: PageWriter } => ({
	data: lazyRequire("./user-report/data") as PageCollector,
	page: lazyRequire("./user-report") as PageWriter,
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
 * written in one rename. A failure leaves no page and no console line: the rule's
 * streams carry ESLint's output only.
 */
const writePage = (config: ReportConfig, result: ReportResult): string | null => {
	if (!config.overviewPath) return null;
	try {
		const { data, page } = loadLayer();
		const payload = data.collectOverviewData({
			comp: result,
			repoRoot: config.root,
			config: { overviewPath: config.overviewPath, ...tuningOf(result) },
			generatedAt: new Date().toISOString(),
			// There is no catalog any more, and the page must not name one.
			catalogPath: null,
		});
		const tmp = `${config.overviewPath}.tmp`;
		ensureDir(path.dirname(config.overviewPath));
		page.writeOverview(payload, tmp);
		fs.renameSync(tmp, config.overviewPath);

		return config.overviewPath;
	} catch {
		return null;
	}
};

/** What one run wrote: the page, or nothing. */
const writeReport = (config: ReportConfig, result: ReportResult): { overviewPath: string | null } => ({
	overviewPath: writePage(config, result),
});

export { writePage, writeReport, type ReportConfig, type ReportResult };
