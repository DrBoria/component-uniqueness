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
import { CATEGORIES, CONFIDENCE, DEFAULTS, THRESHOLD } from "@md-code/component-uniqueness/config/defaults";

import { describeComp } from "@md-code/component-uniqueness/report/errorTypes/index";
import { CATEGORY_LABEL, SIGNALS, ruleLabel } from "@md-code/component-uniqueness/report/vocabulary/labels";
import { buildClusters, buildGroups } from "./groups";
import { planGroup } from "./group-plan";
import { groupConnectionsOf, groupMessageOf } from "@md-code/component-uniqueness/report/group-message";
import { buildFolders } from "./folders";
import * as source from "./source";
import { analyze } from "@md-code/component-uniqueness/report/matchers/index";
import { linksBySignal } from "./links";
import { snapshotOf } from "./snapshot";
import { KIND, SIDE, TIER } from "@md-code/component-uniqueness/constants";
import { withoutUsageKeys } from "@md-code/component-uniqueness/normalize/usage";
import { NAV } from "./tabs";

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

// The page's «CLI Output» is the rule's message, byte for byte.
const cliText = (finding) => String(finding.message ?? "");

/** The same lanes with their two ends exchanged: a connection seen from the other file. */
const swapLinks = (links) => {
	const out = {};
	for (const [signal, list] of Object.entries(links ?? {})) {
		out[signal] = Array.isArray(list) ? list.map((link) => ({ ...link, left: link.right, right: link.left })) : [];
	}

	return out;
};

/** One string list the stored verdict carries (`excluded`, `excludedKeys`). */
const stringsOfEngine = (engine: unknown, field: "excluded" | "excludedKeys"): string[] => {
	if (engine === null || typeof engine !== "object") return [];
	const value = Reflect.get(engine, field);

	return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
};

const buildPair = ({ finding, repoRoot, candidates }) => {
	const left = spanForPlace(repoRoot, finding.left);
	const right = spanForPlace(repoRoot, finding.right);
	if (!left || !right || left.missing || right.missing) return null;

	const leftComp = candidates.get(`${finding.left.path}#${finding.left.name}`);
	const rightComp = candidates.get(`${finding.right?.path}#${finding.right?.name}`);
	// The engine decision (signals keyed by name) and the shared declarations it was
	// compared WITHOUT. The lanes are built from the SAME reduced records the
	// matchers scored, so a removed usage never appears as a red ribbon.
	const engine = finding.evidence?.engine ?? null;
	const excluded = stringsOfEngine(engine, "excluded");
	const keys = new Set(stringsOfEngine(engine, "excludedKeys"));
	const leftRecord = keys.size > 0 && leftComp ? withoutUsageKeys(leftComp, keys) ?? leftComp : leftComp;
	const rightRecord = keys.size > 0 && rightComp ? withoutUsageKeys(rightComp, keys) ?? rightComp : rightComp;
	const analysis = analyze(leftRecord, rightRecord, engine);
	const links = linksBySignal(analysis, left, right);
	// The expanded HTML snapshot and the screen-reader view of each side: the
	// material the Structure and Accessibility boards draw in their middle columns.
	const snapshots = { left: snapshotOf(leftRecord, left), right: snapshotOf(rightRecord, right) };

	return {
		findingId: finding.id,
		kind: finding.kind,
		columns: [{ path: finding.left.path }, { path: finding.right?.path }],
		left,
		right,
		links,
		analysis,
		snapshots,
		excluded,
		cli: cliText(finding),
	};
};

const countBy = (findings, key) => {
	const map = new Map();
	for (const finding of findings) map.set(finding[key], (map.get(finding[key]) ?? 0) + 1);

	return [...map.entries()].map(([value, count]) => ({ value, count }));
};

/** The page's three kinds, in reading order — the only kinds a row may carry. */
const PAGE_KINDS = Object.freeze([
	{ id: KIND.Duplicate, label: "Duplicates" },
	{ id: KIND.GroupOfDuplicates, label: "Group of duplicates" },
	{ id: KIND.DuplicatedPart, label: "Partials" },
]);

/** The page's label for a finding kind. */
const pageLabel = (kind: string): string => PAGE_KINDS.find((entry) => entry.id === kind)?.label ?? kind;

/** A number the engine stated, or nothing; the page prints a dash for nothing. */
const num = (value) => (Number.isFinite(value) ? value : undefined);

/**
 * The engine's own decision, reduced to the terms the verdict panel prints. The
 * values are read, never re-derived.
 */
const engineOf = (decision) => ({
	similarity: num(decision?.similarity),
	categories: Array.isArray(decision?.categories)
		? decision.categories.map((category) => ({
				id: category.id,
				weight: num(category.weight) ?? 0,
				score: num(category.score) ?? 0,
			}))
		: [],
	mass: num(decision?.mass),
	n: num(decision?.n),
	k: num(decision?.k),
	validity: num(decision?.validity),
	volume: num(decision?.volume),
	confidence: num(decision?.confidence),
	score: num(decision?.score),
	threshold: num(decision?.threshold),
});

/** The scoring model, as the engine is configured to run. */
const configOf = (weights, thresholds) => ({
	categories: Object.entries(CATEGORIES).map(([id, category]) => ({
		id,
		label: CATEGORY_LABEL[id] ?? id,
		weight: weights[id] ?? category.weight,
		rules: Object.entries(category.rules).map(([ruleId, rule]) => ({
			id: ruleId,
			label: ruleLabel(ruleId),
			scoreWeight: rule.scoreWeight,
			evidenceWeight: rule.evidenceWeight,
		})),
	})),
	confidence: CONFIDENCE,
	threshold: thresholds.error ?? THRESHOLD,
});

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
		score: match.decision?.score ?? match.decision?.confidence ?? null,
		tier,
		evidence: { engine: match.decision ?? null, reason: match.reason },
	};
};

const collectOverviewData = ({ comp, repoRoot, config = {}, candidates = [], generatedAt }: any) => {
	const findings = describeComp(comp);
	// The table holds the page's three kinds: whole copies, copied parts and the
	// groups the run folds. A filtered-out pair, a missing component and a raw-HTML
	// element are no longer page rows, so they never reach the table.
	const rows = findings
		.filter((finding) => DIFFABLE.has(finding.kind))
		.map(({ confidence, ...finding }) => ({
			...finding,
			score: finding.decision?.score ?? confidence ?? null,
		}));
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
	const withPair = rows.map((finding) => ({
		...finding,
		label: pageLabel(finding.kind),
		hasPair: pairsById.has(finding.id),
		pairId: finding.id,
	}));
	withPair.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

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
	const pairGroups = buildGroups(withPair);
	const groups = [...clusterGroups, ...pairGroups]
		.filter((group) => group.count >= 3)
		.sort(
			(a, b) =>
				b.count - a.count || (b.minScore ?? 0) - (a.minScore ?? 0) || a.name.localeCompare(b.name),
		);

	// ── the group fold ──────────────────────────────────────────────────────────
	// The ENGINE's groups are the source: one row per group, the canonical on the
	// left, every other member a switchable tab. The member pairs keep their pair
	// pages but stop being rows of their own. The plan is the same one the rule
	// used to write the group message, so the two cannot disagree.
	const byEntityId = new Map(candidates.map((entity) => [`${entity.path}#${entity.name}`, entity]));
	const placeOfId = (id) => {
		const at = id.lastIndexOf("#");
		const file = at < 0 ? id : id.slice(0, at);
		const name = at < 0 ? "—" : id.slice(at + 1);
		const entity = byEntityId.get(id) as { line?: number; endLine?: number; kind?: string } | undefined;

		return { name, path: file, line: entity?.line ?? null, endLine: entity?.endLine ?? entity?.line ?? null, kind: entity?.kind ?? null };
	};
	const groupFindings = [];
	const foldedIds = new Set();
	const foldedMessages = new Map();
	for (const group of comp.groups ?? []) {
		if ((group.members ?? []).length < DEFAULTS.groupMinMembers) continue;
		const plan = planGroup({ members: group.members, canonical: group.anchor }, withPair);
		if (plan === null) continue;
		const chosen = withPair.find((finding) => finding.id === plan.chosen.pairId);
		if (!chosen) continue;

		const sources = plan.tabs.flatMap((tab) => {
			const pair = pairs.find((entry) => entry.findingId === tab.pairId);
			if (pair === undefined) return [];
			// THE ANCHOR IS THE LEFT SIDE OF EVERY CONNECTION, exactly as the rule
			// words it. A pair the engine decided as `app ↔ canon` is turned round when
			// the canon is the group's anchor, link ends included.
			const anchor = String(plan.anchor);
			const anchorPath = anchor.slice(0, Math.max(0, anchor.lastIndexOf("#")));
			const firstPath = pair.columns[0]?.path ?? "";
			const anchorFirst = firstPath === anchorPath;
			const leftPath = anchorFirst ? firstPath : (pair.columns[1]?.path ?? "");
			const rightPath = anchorFirst ? (pair.columns[1]?.path ?? "") : firstPath;

			return [{ leftPath, rightPath, links: anchorFirst ? pair.links : swapLinks(pair.links) }];
		});
		const message = groupMessageOf({ connections: groupConnectionsOf(sources) });
		const id = `group:${plan.anchor}`;
		const pair = pairs.find((entry) => entry.findingId === plan.chosen.pairId) ?? null;
		groupFindings.push({
			...chosen,
			id,
			kind: KIND.GroupOfDuplicates,
			label: pageLabel(KIND.GroupOfDuplicates),
			message,
			tier: plan.hasError ? TIER.Error : TIER.Warn,
			score: plan.score ?? undefined,
			clusterScore: plan.score ?? undefined,
			left: { ...placeOfId(plan.anchor), side: SIDE.Canon },
			// The row opens on its FIRST tab: the message names the members in that
			// same order.
			right: { ...placeOfId(plan.tabs[0]?.member ?? plan.chosen.member), side: SIDE.App },
			members: plan.tabs.map((tab) => ({
				...placeOfId(tab.member),
				id: tab.pairId,
				findingId: tab.pairId,
				direct: tab.direct,
				score: tab.score ?? undefined,
			})),
			clusterMembers: plan.tabs.map((tab) => ({
				...placeOfId(tab.member),
				id: tab.pairId,
				score: tab.score ?? undefined,
			})),
			groupId: id,
			pairs: plan.foldedIds.length,
			hasPair: pair !== null,
			pairId: pair === null ? null : id,
		});
		if (pair) {
			// The group row opens the chosen pair's page, but its «CLI Output» block is
			// the GROUP's message. The group's entry is ADDED beside the pair it opens:
			// a member tab still needs its own board under its own id.
			pairs.push({ ...pair, findingId: id, cli: message });
		}
		for (const foldedId of plan.foldedIds) {
			foldedIds.add(foldedId);
			foldedMessages.set(foldedId, message);
		}
	}

	const members = withPair.map((finding) =>
		foldedIds.has(finding.id)
			? { ...finding, kind: KIND.GroupOfDuplicates, folded: true, message: foldedMessages.get(finding.id) ?? finding.message }
			: finding,
	);
	const rowsOut = [...members, ...groupFindings].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

	const folders = buildFolders(withPair);
	const folderCount = (node) => 1 + node.children.reduce((sum, child) => sum + folderCount(child), 0);
	const roots = new Set(findings.map((f) => (f.left?.path ?? "").split("/")[0]).filter(Boolean));
	const weights = { ...DEFAULT_WEIGHTS, ...(config.weights ?? {}) };
	const thresholds = { ...DEFAULT_THRESHOLDS, ...(config.thresholds ?? {}) };

	const decisions = {};
	for (const finding of rowsOut) {
		const raw = finding.evidence?.engine;
		if (raw) decisions[finding.id] = engineOf(raw);
	}

	return {
		meta: {
			tool: pkg.name,
			version: pkg.version,
			repoRoot,
			repoName: path.basename(repoRoot),
			generatedAt: generatedAt ?? new Date().toISOString(),
			weights,
			thresholds,
			tabs: NAV,
			filesScanned: comp.files ?? 0,
			canonCount: comp.canonCount ?? 0,
			appCount: comp.appCount ?? 0,
			roots: [...roots],
		},
		stats: {
			// One per finding the rule reported: a folded member still counts, a
			// synthesized group row does not (it re-draws those members).
			findings: members.length,
			pairs: pairsById.size,
			groups: groups.length,
			folders: folderCount(folders),
		},
		kinds: PAGE_KINDS.map((kind) => ({
			...kind,
			count: members.filter((finding) => finding.kind === kind.id).length,
		})),
		signals: SIGNALS.map((s) => ({ key: s.key, label: s.label, short: s.short, color: s.color, what: s.what })),
		findings: rowsOut,
		pairs,
		groups,
		folders,
		decisions,
		config: configOf(weights, thresholds),
	};
};

export { collectOverviewData, spanForPlace };
