"use strict";

// Assemble the ONE JSON payload the overview renders.
//
// The MODEL states facts only: the two source spans (raw lines), the SEMANTIC
// links (which token matches which, per signal), the per-signal scores, the
// decision and the CLI block. It computes NO diff, NO character range, NO mark —
// code-diff does all of that in the browser from these facts. The HTML file is
// self-contained: openable from disk, no server, no network, no sidecar files.

import * as path from "node:path";
import * as pkg from "@md-code/component-uniqueness/package.json";
import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS } from "@md-code/component-uniqueness/decision-maker";

import { describeComp } from "@md-code/component-uniqueness/report/errorTypes/index";
import { findingText } from "@md-code/component-uniqueness/report/cli-report";
import { SIGNALS } from "@md-code/component-uniqueness/report/vocabulary/labels";
import { buildClusters, buildGroups } from "./groups";
import { buildFolders } from "./folders";
import * as source from "./source";
import { analyze } from "@md-code/component-uniqueness/report/matchers/index";
import { linksBySignal } from "./links";
import { snapshotOf } from "./snapshot";
import { signOf } from "./signs";
import { KIND, SIDE, TIER } from "@md-code/component-uniqueness/constants";

// A pair (`duplicate`) and a copied part are shown side-by-side; a missing
// cluster, raw-html element and filtered-out pair are informational rows.
const DIFFABLE = new Set([KIND.Duplicate, KIND.Part]);

const abs = (repoRoot, relPath) => (path.isAbsolute(relPath) ? relPath : path.resolve(repoRoot, relPath));

const spanForPlace = (repoRoot, item) => {
	if (!item || !item.path) return null;
	const span = source.spanOf(abs(repoRoot, item.path), item.line, item.endLine ?? item.line);

	return {
		name: item.name ?? null,
		path: item.path,
		line: item.line ?? span.startLine,
		startLine: span.startLine,
		endLine: span.endLine,
		lines: span.lines.map((l) => l.text),
		missing: span.missing,
	};
};

// The CLI block for a pair: the single string the terminal prints for it.
const cliText = (finding, candidates) => findingText(finding, candidates);

const buildPair = ({ finding, repoRoot, candidates }) => {
	const left = spanForPlace(repoRoot, finding.left);
	const right = spanForPlace(repoRoot, finding.right);
	if (!left || !right || left.missing || right.missing) return null;

	const leftComp = candidates.get(`${finding.left.path}#${finding.left.name}`);
	const rightComp = candidates.get(`${finding.right?.path}#${finding.right?.name}`);
	// The matcher models read the ENGINE decision (signals keyed by name), not the
	// explained one (signals as an array of rows for the panel).
	const analysis = analyze(leftComp, rightComp, finding.evidence?.engine ?? null);
	const links = linksBySignal(analysis, left, right);
	// The expanded HTML snapshot and the screen-reader view of each side: the
	// material the Structure and Accessibility boards draw in their middle columns.
	const snapshots = { left: snapshotOf(leftComp, left), right: snapshotOf(rightComp, right) };

	return {
		findingId: finding.id,
		kind: finding.kind,
		columns: [{ path: finding.left.path }, { path: finding.right?.path }],
		left,
		right,
		links,
		analysis,
		snapshots,
		cli: cliText(finding, candidates),
	};
};

const countBy = (findings, key) => {
	const map = new Map();
	for (const finding of findings) map.set(finding[key], (map.get(finding[key]) ?? 0) + 1);

	return [...map.entries()].map(([value, count]) => ({ value, count }));
};

// A cluster is a group, not a list of pairs, but every member of it still has a
// diff: the member against the canonical it copies. Those pairs are built here so
// a group row can open the code of any member — they never become findings, so
// the table still holds exactly the verdicts the rule reports.
const clusterPairId = (match) =>
	`cluster:${match.app?.path ?? match.app?.sourceFile ?? ""}#${match.app?.name ?? ""}=>${match.canon?.path ?? match.canon?.sourceFile ?? ""}#${match.canon?.name ?? ""}`;

const findingOfClusterMatch = (match) => {
	const tier = match.tier ?? match.decision?.tier ?? null;
	const side = (entity, entitySide) => ({
		name: entity?.name ?? null,
		path: entity?.path ?? entity?.sourceFile ?? null,
		line: entity?.line ?? null,
		endLine: entity?.endLine ?? null,
		side: entitySide,
	});

	return {
		id: clusterPairId(match),
		kind: KIND.Duplicate,
		left: side(match.app, SIDE.App),
		right: side(match.canon, SIDE.Canon),
		confidence: match.decision?.confidence ?? null,
		tier,
		evidence: { engine: match.decision ?? null, reason: match.reason },
	};
};

const collectOverviewData = ({ comp, repoRoot, config = {}, candidates = [], generatedAt }: any) => {
	const findings = describeComp(comp);
	// THE TABLE SHOWS WHAT THE RULE SHOWS. Every pair verdict (the kind is
	// `duplicate`) becomes a diagnostic on the app component's line; a filtered-out
	// pair, a cluster and a copied part stay counters on the summary. Keeping the
	// table to the verdicts is what makes it agree, row for row, with
	// `eslint --format json` on the same folder.
	const rows = findings.filter((finding) => finding.kind === KIND.Duplicate);
	const candidateMap = new Map(candidates.map((c) => [`${c.path}#${c.name}`, c]));

	const pairs = [];
	const pairsById = new Map();
	for (const finding of rows) {
		if (!DIFFABLE.has(finding.kind)) continue;
		const pair = buildPair({ finding, repoRoot, candidates: candidateMap });
		if (!pair) continue;
		pairs.push(pair);
		pairsById.set(finding.id, pair.findingId);
	}
	const withPair = rows.map((finding) => ({ ...finding, hasPair: pairsById.has(finding.id) }));
	withPair.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));

	// The group table has two sources: the engine's clusters (locals that copied one
	// canon without asking it) and the connected pair graph (verdicts that already
	// found each other). Both are "groups of duplicates" to a reader, and neither
	// can overlap the other — a cluster's matches are removed from the pair list.
	const clusterPairsById = new Map();
	for (const cluster of comp.missingClusters ?? []) {
		for (const match of cluster.matches ?? []) {
			const finding = findingOfClusterMatch(match);
			const pair = buildPair({ finding, repoRoot, candidates: candidateMap });
			if (!pair) continue;
			pairs.push(pair);
			clusterPairsById.set(finding.id, pair.findingId);
		}
	}

	const clusterGroups = buildClusters(comp.missingClusters, (match) => clusterPairsById.get(clusterPairId(match)) ?? null);
	const groups = [...clusterGroups, ...buildGroups(withPair)].sort(
		(a, b) => b.count - a.count || (b.maxConfidence ?? 0) - (a.maxConfidence ?? 0) || a.name.localeCompare(b.name),
	);

	// The Partials tab: one row per copied part (a local fragment that is a slice of
	// a canonical component). The engine finds none yet for this tool, so the list is
	// empty and the tab says "0" instead of failing.
	const parts = findings
		.filter((finding) => finding.kind === KIND.Part)
		.map((finding) => ({
			id: finding.id,
			a: finding.left ?? null,
			b: finding.right ?? null,
			confidence: finding.confidence ?? null,
			tier: finding.tier ?? null,
			sign: signOf(finding.evidence?.engine ?? finding.decision ?? null),
		}));

	const folders = buildFolders(withPair);
	const folderCount = (node) => 1 + node.children.reduce((sum, child) => sum + folderCount(child), 0);
	const roots = new Set(findings.map((f) => (f.left?.path ?? "").split("/")[0]).filter(Boolean));
	const weights = { ...DEFAULT_WEIGHTS, ...(config.weights ?? {}) };
	const thresholds = { ...DEFAULT_THRESHOLDS, ...(config.thresholds ?? {}) };

	return {
		meta: {
			tool: pkg.name,
			version: pkg.version,
			repoRoot,
			repoName: path.basename(repoRoot),
			generatedAt: generatedAt ?? new Date().toISOString(),
			weights,
			thresholds,
			filesScanned: comp.files ?? 0,
			canonCount: comp.canonCount ?? 0,
			appCount: comp.appCount ?? 0,
			roots: [...roots],
		},
		stats: {
			findings: withPair.length,
			duplicates: withPair.filter((f) => f.tier === TIER.Error).length,
			warnings: withPair.filter((f) => f.tier === TIER.Warn).length,
			missing: findings.filter((f) => f.kind === KIND.Missing).length,
			rawHtml: findings.filter((f) => f.kind === KIND.RawHtml).length,
			parts: findings.filter((f) => f.kind === KIND.Part).length,
			dropped: findings.filter((f) => f.kind === KIND.Dropped).length,
			pairs: pairs.length,
			groups: groups.length,
			folders: folderCount(folders),
		},
		byKind: countBy(withPair, "kind"),
		signals: SIGNALS.map((s) => ({ key: s.key, label: s.label, short: s.short, color: s.color, what: s.what })),
		findings: withPair,
		pairs,
		groups,
		parts,
		folders,
		decisions: { weights, thresholds },
	};
};

export { collectOverviewData, spanForPlace };
