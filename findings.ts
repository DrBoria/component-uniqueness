"use strict";

// FINDINGS: one diagnostic per component line, rendered exactly once.
//
// The rule reports what this module produced — the same text from the database
// (`components_findings`, written by the build) and from the live file (computed
// against the stored facts). One renderer for both is what keeps the two from
// drifting apart: the message lives here, not in the rule.
//
// The sentence is the verdict's OWN sentence (score and category numbers, never
// a percentage). The KIND is the message id; the ESLint severity is whatever the
// consumer's config gives the rule, so the descriptor carries none.

import { KIND, RULE_ID, VERDICT_KINDS } from "@md-code/component-uniqueness/constants";
import { DEFAULT_SEVERITY } from "@md-code/component-uniqueness/config/defaults";
import type { Match } from "@md-code/component-uniqueness/decision-maker";

/** The two ends of a pair, reduced to what a finding and the catalog need. */
interface Side {
	name: string;
	sourceFile: string;
	line: number;
	endLine: number;
	kind?: string;
}

interface SideInput {
	name: string;
	sourceFile?: string;
	path?: string;
	line?: number;
	endLine?: number;
	kind?: string;
}

const sideOf = (entity: SideInput): Side => ({
	name: entity.name,
	sourceFile: entity.sourceFile ?? entity.path ?? "",
	line: entity.line ?? 1,
	endLine: entity.endLine ?? entity.line ?? 1,
	kind: entity.kind,
});

/** One decided pair, flattened: the shape both the rows and the rule read. */
interface Flat {
	a: Side;
	b: Side;
	confidence: number;
	kind: string;
	reason: string;
	aId?: string;
	bId?: string;
}

interface Hit {
	self: Side;
	other: Side;
	confidence: number;
	reason: string;
	kind: string;
}

/** The message id of a kind: the verdict's geometry, one id per kind. */
const messageIdOf = (kind: string): string =>
	VERDICT_KINDS.includes(kind) ? kind : KIND.Duplicate;

/**
 * One diagnostic per component line: the best match only. The canonical is the
 * reference and is never the offender, so only pairs whose LEFT side is this
 * file are kept.
 */
const selectCanonicalLines = (matches: readonly Flat[], relPath: string): Hit[] => {
	const byLine = new Map<string, Hit[]>();
	for (const match of matches) {
		const self = match.a;
		const other = match.b;
		if (!self || self.sourceFile !== relPath) continue;
		const key = `${self.name}#${self.line}`;
		byLine.set(key, [...(byLine.get(key) ?? []), { self, other, confidence: match.confidence || 0, reason: match.reason || "", kind: match.kind }]);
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
	}

	return out;
};

/** A finding row as the database stores it: 1-based line and column. */
const findingRow = (path: string, hit: Hit) => ({
	path,
	line: hit.self.line,
	column: 1,
	endLine: hit.self.endLine,
	endColumn: 1,
	// Stored for the catalog's counters only; the descriptor never carries it.
	severity: DEFAULT_SEVERITY,
	// The kind is kept beside the rule id: the store has no kind column, and a
	// stored finding must still answer with the right message id.
	rule: `${RULE_ID}#${hit.kind}`,
	message: hit.reason,
});

const flatten = (matches: readonly Match[]): Flat[] =>
	matches.map((match) => ({
		a: sideOf(match.app),
		b: sideOf(match.canon),
		confidence: match.decision.score,
		kind: match.kind,
		reason: match.reason,
		aId: match.app.sourceFile === undefined ? undefined : `${match.app.sourceFile}#${match.app.line ?? 1}`,
		bId: match.canon.sourceFile === undefined ? undefined : `${match.canon.sourceFile}#${match.canon.line ?? 1}`,
	}));

const filesOf = (matches: readonly Flat[]): Set<string> => {
	const files = new Set<string>();
	for (const match of matches) {
		if (match.a?.sourceFile) files.add(match.a.sourceFile);
		if (match.b?.sourceFile) files.add(match.b.sourceFile);
	}

	return files;
};

/** One row per component line, whatever its kind. */
const findingsOf = (matches: readonly Flat[]) => {
	const rows = [];
	for (const file of [...filesOf(matches)].sort()) {
		rows.push(...selectCanonicalLines(matches, file).map((hit) => findingRow(file, hit)));
	}

	return rows;
};

/** What `@md-code/component-uniqueness/report/write` stores per pair. */
const pairRows = (matches: readonly Match[]) =>
	matches.map((match) => ({
		a: sideOf(match.app).sourceFile,
		b: sideOf(match.canon).sourceFile,
		filter: "kept",
		// THE ENGINE'S OWN ANSWER, WHOLE: similarity, the categories with their
		// weights and items, mass, n, k, validity, volume, confidence, score,
		// threshold, match — and the kind it decided. A warm run parses this back,
		// so the page it writes states the same numbers the cold run decided with.
		signals: JSON.stringify(match.decision),
		confidence: match.decision.confidence,
		tier: match.tier,
		reason: match.reason,
	}));

/** The per-signal score of a stored row, `null` when the category observed nothing. */
const signalScore = (signal: unknown): number | null => {
	if (signal === null || typeof signal !== "object") return null;
	const applicable = Reflect.get(signal, "applicable");
	const score = Reflect.get(signal, "score");

	return applicable === false || typeof score !== "number" ? null : score;
};

/** The kind a stored row's rule column carries (`md-code-components/x#duplicate`). */
const kindOfRow = (rule: string): string => {
	const marker = rule.lastIndexOf("#");

	return marker < 0 ? KIND.Duplicate : messageIdOf(rule.slice(marker + 1));
};

/** A database row → what `context.report` takes. No severity: the config owns it. */
const descriptorOf = (row: { line: number; column: number; endLine: number; endColumn: number; rule: string; message: string }) => ({
	line: row.line,
	column: Math.max(0, row.column - 1),
	endLine: row.endLine,
	endColumn: Math.max(0, row.endColumn - 1),
	messageId: kindOfRow(row.rule),
	data: { reason: row.message },
});

/** The same rows, straight from a pair list (the editor's path). */
const descriptorsFor = (matches: readonly Flat[], relPath: string) =>
	selectCanonicalLines(matches, relPath).map((hit) => descriptorOf(findingRow(relPath, hit)));

export {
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
export type { Flat, Hit, Side };
