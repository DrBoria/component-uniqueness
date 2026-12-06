"use strict";

// THE WARM RUN'S PAGE. Nothing changed since the last build, so the compare is
// not re-run — but the page still has to be written (a run with `overviewPath`
// set writes it every time). Its data is rebuilt from what the index already
// holds: the facts table (every component, with the trees the boards draw), the
// pairs table (the engine's verdicts, stored as they were decided) and the canon
// files that live outside the manifest (re-parsed from the list the build stored,
// because they never enter the facts table).

import { corpusOf } from "@md-code/component-uniqueness/corpus";
import type { Component } from "@md-code/component-uniqueness/corpus";
import type { Match } from "@md-code/component-uniqueness/decision-maker";
import type { ReportResult } from "@md-code/component-uniqueness/report/write";

import type { Options } from "./options";
import { allFacts, allGroups, allPairs, getMeta } from "./store";
import type { Db, PairRecord } from "./store";

/** The engine's verdict as the pairs table stores it: the whole decision, as JSON. */
type Decision = Match["decision"];
type Signal = Decision["signals"][string];
type Category = Decision["categories"][number];
type Item = Category["items"][number];

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === "string";

const isNumberRecord = (value: unknown): value is Readonly<Record<string, number>> =>
	isRecord(value) && Object.values(value).every(isNumber);

const isItem = (value: unknown): value is Item =>
	isRecord(value) &&
	isText(value.rule) &&
	isText(value.state) &&
	isNumber(value.x) &&
	isNumber(value.scoreWeight) &&
	isNumber(value.contribution);

const isCategory = (value: unknown): value is Category =>
	isRecord(value) &&
	isText(value.id) &&
	isNumber(value.weight) &&
	isNumber(value.score) &&
	isNumber(value.scoreWeightTotal) &&
	Array.isArray(value.items) &&
	value.items.every(isItem);

const isSignal = (value: unknown): value is Signal =>
	isRecord(value) && isNumber(value.score) && typeof value.applicable === "boolean" && isNumberRecord(value.evidence);

/** Everything the build serialized, checked: a truncated row is not a decision. */
const isDecision = (value: unknown): value is Decision => {
	if (!isRecord(value)) return false;
	const thresholds = value.thresholds;

	return (
		isNumber(value.similarity) &&
		Array.isArray(value.categories) &&
		value.categories.every(isCategory) &&
		isNumber(value.mass) &&
		isNumber(value.n) &&
		isNumber(value.k) &&
		isNumber(value.validity) &&
		isNumber(value.volume) &&
		isNumber(value.confidence) &&
		isNumber(value.score) &&
		isNumber(value.threshold) &&
		typeof value.match === "boolean" &&
		isRecord(value.signals) &&
		Object.values(value.signals).every(isSignal) &&
		isNumberRecord(value.weights) &&
		isRecord(thresholds) &&
		isNumber(thresholds.error) &&
		isNumber(thresholds.warn) &&
		isText(value.kind) &&
		(value.tier === null || isText(value.tier)) &&
		typeof value.isError === "boolean" &&
		Array.isArray(value.vetoes) &&
		value.vetoes.every(isText) &&
		isText(value.reason)
	);
};

/** The stored row's verdict. A row that does not parse is a corrupt index, not a
 *  clean workspace, so the run fails instead of writing a page with no numbers. */
const decisionOf = (row: PairRecord): Decision => {
	let raw: unknown;
	try {
		raw = JSON.parse(row.signals);
	} catch {
		throw new Error(`components_pairs: the verdict of ${row.a} => ${row.b} is not JSON`);
	}
	if (!isDecision(raw)) throw new Error(`components_pairs: the verdict of ${row.a} => ${row.b} is incomplete`);

	return raw;
};

/** The components of one file, grouped so a stored pair's two paths can be resolved. */
const byPathOf = (entities: readonly Component[]): Map<string, Component[]> => {
	const byPath = new Map<string, Component[]>();
	for (const entity of entities) byPath.set(entity.path, [...(byPath.get(entity.path) ?? []), entity]);

	return byPath;
};

/** One stored pair, resolved back into the engine's `Match` shape. */
const matchOf = (row: PairRecord, byPath: ReadonlyMap<string, Component[]>): Match | null => {
	// A pair is stored by its two FILES: the first component of each file is the
	// one the build compared. The canonical flags are not consulted — a canon
	// folder can itself be outside the lint root, so both sides are "canonical".
	const app = (byPath.get(row.a) ?? [])[0];
	const canon = (byPath.get(row.b) ?? [])[0];
	if (app === undefined || canon === undefined) return null;
	const decision = decisionOf(row);

	return { app, canon, decision, tier: decision.tier, reason: row.reason || decision.reason, kind: decision.kind };
};

/** The report a warm run renders from the index, in the shape the build hands it. */
const storedReport = (db: Db, _options: Options): ReportResult => {
	const facts = allFacts(db);
	const everything = corpusOf(facts, null).entities as Component[];
	const byPath = byPathOf(everything);
	// The stored table keeps every comparison (a canon-with-canon pair included),
	// and the page draws every one of them: a copy in a canon folder is a file
	// like any other, so a warm run states the same pairs the cold run did.
	const matches = allPairs(db).flatMap((row) => {
		const match = matchOf(row, byPath);

		return match === null ? [] : [match];
	});

	return {
		files: Number(getMeta(db, "files") ?? facts.length),
		canonCount: everything.filter((entity) => entity.canonical).length,
		appCount: everything.length,
		// Every stored pair is drawn: a copy outside the lint root is a file ESLint
		// visits like any other.
		matches,
		// The groups are stored with the pairs: a warm run draws the same rows.
		groups: allGroups(db).map((row) => ({ members: JSON.parse(row.members) as string[], anchor: row.anchor })),
		// The filters' rejects are not stored: a warm run reports what the index kept.
		dropped: [],
		missingClusters: [],
		parts: [],
	};
};

export { storedReport };
