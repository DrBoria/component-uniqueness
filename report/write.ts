"use strict";

// THE REPORT: the catalog (and, when asked, the page) is a VIEW of the verdicts
// the build just stored — same matches, same tiers, written once, at the end of a
// successful build. Nothing here compares anything.

import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

import { relPosix, writeFileAtomic } from "@md-code/utils/fs";

import { signalScore } from "@md-code/component-uniqueness/findings";
import { renderComponentReport } from "./cli-report";

const require_ = createRequire(__filename);

/** One side of a match: the identity plus the place, so a reader can point at it.
 * `a` is the candidate (the file a finding lands on), `b` the canonical it copies. */
const sideRecord = (side) => ({
	name: side.name,
	path: side.sourceFile,
	sourceFile: side.sourceFile,
	line: side.line,
	endLine: side.endLine,
});

/** The per-signal scores a reference sheet reads as its `topSign`. */
const signalScores = (signals) =>
	Object.fromEntries(
		Object.entries(signals ?? {}).map(([key, signal]) => [key, signalScore(signal)]),
	);

/** The catalog envelope: `component-catalog.json` documents exactly these keys. */
const catalogOf = (o, result) => ({
	generatedAt: new Date().toISOString(),
	root: o.root,
	weights: o.weights,
	thresholds: o.thresholds,
	files: result.files,
	canonCount: result.canonCount,
	appCount: result.appCount,
	matches: result.matches.map((match) => ({
		a: sideRecord(match.app),
		b: sideRecord(match.canon),
		confidence: match.decision.confidence,
		tier: match.tier,
		reason: match.reason,
		signals: signalScores(match.decision.signals),
	})),
	dropped: result.dropped.map((entry) => ({ app: entry.match.app.name, canon: entry.match.canon.name, filter: entry.filter, reason: entry.reason })),
	missingClusters: result.missingClusters,
	parts: result.parts ?? [],
});

// A line to the real stderr, SYNCHRONOUSLY: a worker's `process.stderr.write` is
// piped to the parent and torn down before it drains, so the report would never
// reach the terminal. fd 2 is process-wide; `writeSync` is a syscall.
const say = (text: string): void => {
	fs.writeSync(2, text.endsWith("\n") ? text : `${text}\n`);
};

const writeReports = (o, result) => {
	// `exportPath` is a directory the run names, not one it may assume: a first run
	// on a fresh checkout writes into it before anything else could have made it.
	fs.mkdirSync(path.dirname(o.catalogFile), { recursive: true });
	writeFileAtomic(o.catalogFile, `${JSON.stringify(catalogOf(o, result), null, "\t")}\n`);
	if (o.overview !== false) {
		try {
			// A broken page must not break the build: the catalog is the artifact.
			const data = require_("@md-code/component-uniqueness/report/user-report/data");
			const page = require_("@md-code/component-uniqueness/report/user-report");
			page.writeOverview(data.collectOverviewData({ comp: result, repoRoot: o.root, config: o }), o.overview);
		} catch (err) {
			console.error(`index: overview not written — ${err?.message ?? String(err)}`);
		}
	}
	// The markdown report is the page in a terminal: printed once, after the
	// catalog and the page exist, through a synchronous fd-2 write.
	if (o.progress !== false) {
		try {
			const text = renderComponentReport(result, false);
			if (text) say(text);
		} catch {
			// A report is a courtesy; the catalog and the findings are the answer.
		}
	}

	return relPosix(o.root, o.catalogFile);
};

export { catalogOf, say, writeReports };
