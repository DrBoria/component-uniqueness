"use strict";

// ── THE OVERVIEW PAGE ───────────────────────────────────────────────────────
//
// The page is written through the ONE writer every md-code rule uses
// (`@md-code/eslint-plugin/report/html`): cu brings its payload, its title, the
// payload id its script reads and its prebuilt UI bundle. The React app under
// `report/user-report/src` is the page's UI; nothing here writes HTML itself.
//
// The page is written on every run with `overviewPath` set, warm ones included.
// A page that cannot be written is one sentence on stderr — the lint result is
// the rule's job, the page is a courtesy.

import { PAGE_WRITE_FAILED, writePage as writeSharedPage } from "@md-code/eslint-plugin/report/html";
import { logError } from "@md-code/eslint-plugin/report/cli";

import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS } from "@md-code/component-uniqueness/decision-maker";
import type { Match } from "@md-code/component-uniqueness/decision-maker";
import type { CorpusComponent, Dropped } from "@md-code/component-uniqueness/filter";
import { getBundle } from "@md-code/component-uniqueness/report/user-report/build/bundle";
import { collectOverviewData } from "@md-code/component-uniqueness/report/user-report/data";
import { useComponentSpans } from "@md-code/component-uniqueness/report/user-report/data/source";

/** What one run can say about the project, in the shape the page's collector reads. */
export type PageResult = {
	readonly root: string;
	readonly files: number;
	readonly canonCount: number;
	readonly appCount: number;
	readonly matches: readonly Match[];
	readonly dropped: readonly Dropped[];
	readonly groups: readonly { readonly members: readonly string[]; readonly anchor: string }[];
	readonly components: readonly CorpusComponent[];
};

/** The tuning the page prints: the engine's own when a pair proves it. */
const tuningOf = (result: PageResult): Record<string, unknown> => {
	const decision = result.matches[0]?.decision;

	return {
		weights: decision?.weights ?? DEFAULT_WEIGHTS,
		thresholds: decision?.thresholds ?? DEFAULT_THRESHOLDS,
	};
};

/** The page, when a path is configured; `null` when the run writes none. */
export const writePage = (result: PageResult, overviewPath: string | false | null): string | null => {
	if (!overviewPath) return null;
	useComponentSpans(result.components, result.root);
	const comp = {
		matches: result.matches,
		dropped: result.dropped,
		missingClusters: [],
		parts: [],
		candidates: result.components,
		groups: result.groups,
		files: result.files,
		canonCount: result.canonCount,
		appCount: result.appCount,
	};
	const payload = collectOverviewData({
		comp: comp as never,
		repoRoot: result.root,
		config: { overviewPath, ...tuningOf(result) },
		generatedAt: new Date().toISOString(),
	});
	const repoName = String((payload as { meta?: { repoName?: unknown } }).meta?.repoName ?? "");
	try {
		return writeSharedPage(overviewPath, {
			data: payload,
			bundle: getBundle(),
			title: `Component uniqueness — ${repoName}`,
			payloadId: "utils-data",
		}).path;
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error ?? "");
		logError(reason ? `${PAGE_WRITE_FAILED} (${overviewPath}): ${reason}` : `${PAGE_WRITE_FAILED} (${overviewPath})`);

		return null;
	}
};
