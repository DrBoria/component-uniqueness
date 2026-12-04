"use strict";

// FINDINGS: one diagnostic per component line, rendered exactly once.
//
// The rule reports what this module produced — the same text from the database
// (`components_findings`, written by the build) and from the live file (computed
// against the stored facts). One renderer for both is what keeps the two from
// drifting apart: the message lives here, not in the rule.

import { CODE, REPORT_LIMITS, RULE_ID } from "@md-code/component-uniqueness/constants";

/** The larger the gap, the more separate the runner-up is: one line, one+ message. */
const { CANON_TIE } = REPORT_LIMITS;

const DUPLICATE = (name: string, other: string, reason: string) =>
	`Component "${name}" duplicates the canonical "${other}" (${reason}).`;
const NEAR = (name: string, other: string, reason: string) =>
	`Component "${name}" is a near-duplicate of the canonical "${other}" (${reason}).`;

const severityOfTier = (tier: string): "error" | "warn" | null =>
	tier === "error" ? "error" : tier === "warn" ? "warn" : null;

// The two ends of a pair, reduced to what a finding and the catalog need.
type Side = {
	name: string;
	sourceFile: string;
	line: number;
	endLine: number;
	kind?: string;
	framework?: unknown;
};

type SideInput = {
	name: string;
	sourceFile?: string;
	path?: string;
	line?: number;
	endLine?: number;
	kind?: string;
	framework?: unknown;
};

const sideOf = (entity: SideInput): Side => ({
	name: entity.name,
	sourceFile: entity.sourceFile ?? entity.path ?? "",
	line: entity.line ?? 1,
	endLine: entity.endLine ?? entity.line ?? 1,
	kind: entity.kind,
	framework: entity.framework,
});

type Match = {
	app: SideInput;
	canon: SideInput;
	decision: { confidence: number; signals?: Record<string, unknown> };
	tier: string;
	reason: string;
};

type Flat = {
	a: Side;
	b: Side;
	confidence: number;
	tier: string;
	reason: string;
	aId?: string;
	bId?: string;
};

type Hit = { self: Side; other: Side; confidence: number; reason: string; tier: string };

// One diagnostic per component line: the best match, plus the runner-up when the
// gap to it is smaller than CANON_TIE. `matches` is the flattened catalog shape
// ({a, b, confidence, tier, reason}); only pairs touching `relPath` are kept.
const selectCanonicalLines = (matches: Flat[], relPath: string): Hit[] => {
	const byLine = new Map<string, Hit[]>();
	for (const match of matches) {
		// ONE direction: the candidate duplicates a canonical. The canonical is the
		// reference and is never the offender, so it never gets a diagnostic.
		const self = match.a;
		const other = match.b;
		if (!self || self.sourceFile !== relPath) continue;
		const key = `${self.name}#${self.line}`;
		const found = byLine.get(key) ?? [];
		found.push({ self, other, confidence: match.confidence || 0, reason: match.reason || "", tier: match.tier });
		byLine.set(key, found);
	}
	const out: Hit[] = [];
	for (const candidates of byLine.values()) {
		candidates.sort(
			(x, y) =>
				y.confidence - x.confidence ||
				String(x.other?.sourceFile).localeCompare(String(y.other?.sourceFile)) ||
				String(x.other?.name).localeCompare(String(y.other?.name)),
		);
		out.push(candidates[0]);
		const runnerUp = candidates[1];
		if (runnerUp && candidates[0].confidence - runnerUp.confidence < CANON_TIE) out.push(runnerUp);
	}

	return out;
};

// A finding row as the database stores it: 1-based line and column, the rendered
// message, and the pair it came from (so a database row can be traced back).
// `severity` is the finding's TIER (1 = a copy, 2 = worth a look): the lint
// severity is the one the consumer configures for the rule.
const findingRow = (path: string, hit: Hit) => {
	const text = hit.tier === "error" ? DUPLICATE : NEAR;

	return {
		path,
		line: hit.self.line,
		column: 1,
		endLine: hit.self.endLine,
		endColumn: 1,
		severity: hit.tier === "error" ? 1 : 2,
		rule: RULE_ID,
		message: text(hit.self.name, hit.other?.name ?? "", hit.reason),
	};
};

const flatten = (matches: Match[]): Flat[] =>
	matches.map((match) => ({
		a: sideOf(match.app),
		b: sideOf(match.canon),
		confidence: match.decision.confidence,
		tier: match.tier,
		reason: match.reason,
		aId: match.app.sourceFile === undefined ? undefined : `${match.app.sourceFile}#${match.app.line ?? 1}`,
		bId: match.canon.sourceFile === undefined ? undefined : `${match.canon.sourceFile}#${match.canon.line ?? 1}`,
	}));

// `decision.signals` is a record of per-signal results, and only a signal that found
// evidence has a score worth keeping: `components_pairs` stores `null` for the rest.
const field = (value: unknown, key: string): unknown =>
	value !== null && typeof value === "object" ? Reflect.get(value, key) : undefined;

const signalScore = (signal: unknown): number | null => {
	if (field(signal, "hasEvidence") === false) return null;
	const score = field(signal, "score");

	return typeof score === "number" ? score : null;
};

const pairRows = (matches: Match[]) =>
	matches.map((match) => ({
		a: sideOf(match.app).sourceFile,
		b: sideOf(match.canon).sourceFile,
		filter: "kept",
		signals: JSON.stringify(
			Object.fromEntries(Object.entries(match.decision.signals ?? {}).map(([key, signal]) => [key, signalScore(signal)])),
		),
		confidence: match.decision.confidence,
		tier: match.tier,
		reason: match.reason,
	}));

const filesOf = (matches: Flat[]): Set<string> => {
	const files = new Set<string>();
	for (const match of matches) {
		if (match.a?.sourceFile) files.add(match.a.sourceFile);
		if (match.b?.sourceFile) files.add(match.b.sourceFile);
	}

	return files;
};

// One row per component line, whatever its tier: the rule reports all of them,
// and how loud a finding is comes from the rule's severity in the config.
const findingsOf = (matches: Flat[]) => {
	const rows = [];
	for (const file of [...filesOf(matches)].sort()) rows.push(...selectCanonicalLines(matches, file).map((hit) => findingRow(file, hit)));

	return rows;
};

// A stored severity (1 = error tier, 2 = warn tier) is the FINDING's tier: the
// ESLint `messageId` is always the kind `duplicate`, and the severity is what
// the consumer configured.
const messageIdOf = (): string => CODE.Duplicate;

// A database row → what `context.report` takes. Columns are stored 1-based (the
// human convention) and reported 0-based (ESLint's own). The sentence itself is
// the `reason` the message template interpolates, so no text moves.
const descriptorOf = (row: {
	line: number;
	column: number;
	endLine: number;
	endColumn: number;
	severity: number;
	message: string;
}) => ({
	line: row.line,
	column: Math.max(0, row.column - 1),
	endLine: row.endLine,
	endColumn: Math.max(0, row.endColumn - 1),
	severity: row.severity,
	messageId: messageIdOf(),
	data: { reason: row.message },
});

// The same rows, straight from a pair list: the editor's path, and the parity test's
// way of checking that a live file and a built file say the same thing.
const descriptorsFor = (matches: Flat[], relPath: string) =>
	selectCanonicalLines(matches, relPath).map((hit) => descriptorOf(findingRow(relPath, hit)));

export {
	CANON_TIE,
	RULE_ID,
	descriptorOf,
	descriptorsFor,
	findingRow,
	findingsOf,
	flatten,
	messageIdOf,
	pairRows,
	selectCanonicalLines,
	signalScore,
};
export type { Flat, Hit, Match, Side };
