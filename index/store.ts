"use strict";

// THE INDEX IS DATA, AND THIS FILE IS ALL OF THE SQL. Nothing here knows what a
// pair MEANS: a row is a row, and the pipeline that decides what to store lives in
// `workflow.ts`. The reason is the owner's rule for `@md-code/utils`: the shared
// module is lodash — stateless helpers — and a tool's tables, DDL and column names
// belong to the tool. `utils/node/sqlite` gives the connection, the version gate,
// the transaction and the statement cache; the schema below is ours.
//
// WHY THESE SIX TABLES. The build has to answer four questions between two runs:
//
//   manifest   — which files does the rule own, and which of them changed?
//   facts      — what was extracted from each file, so an unchanged file is not
//                parsed again (the parse is the expensive half of a build).
//   components_features— what each entity can be BLOCKED on, so the pairs to compare are
//                joined out of an index instead of a full cross product.
//   components_pairs   — the pair, its verdict and the evidence, per build.
//   components_findings— the same verdicts as the RULE reports them (line, column,
//                severity), because the ESLint side must not re-decide anything.
//   meta       — is the build running, how far did it get, what did it see.
//
// ONE FILE, NO SEPARATE LOG: every write goes through the caller's transaction, so
// a build that dies leaves the previous ready state intact and, at worst, stale
// markers it will redo. `state` is the only thing a reader checks first.

import { rmSync } from "node:fs";
import * as path from "node:path";

import { ensureDir } from "@md-code/utils/fs";
import { closeQuiet, databaseExists, ensureSchema, insertMany, openSqlite, stmt, tx, userVersion } from "@md-code/utils/index";

import { QUERY_LIMITS } from "@md-code/component-uniqueness/constants";
import type { SqliteHandle } from "@md-code/utils/index";
import type { DatabaseSync } from "node:sqlite";
import type { Progress } from "@md-code/utils/chain";
import type { ScopeEntry } from "@md-code/component-uniqueness/scope/rules";

/** The connection the whole file takes first: `node:sqlite`'s handle. */
type Db = DatabaseSync;

/** A finding row plus the pair it came from — the two ends, both root-relative ids. */
export type FindingRecord = FindingRow & { pairA?: string; pairB?: string };

/** One pair as the build judged it. `signals` is the decision's evidence, as JSON. */
export type PairRecord = {
	a: string;
	b: string;
	filter: string;
	signals: string;
	confidence: number;
	tier: string;
	reason: string;
};

/**
 * The schema version this build writes; see `ensureSchema`. Bumped to 2 when the
 * `signals` column started carrying the whole engine decision: a row an older
 * build wrote cannot be read back as a decision, so the file is discarded
 * instead of migrated.
 */
const VERSION = 3;

// The row shapes this tool stores — the columns of the tables whose DDL is
// below.

/** One entity a key was seen on, and how often — the rows behind a duplicate check. */
export type SignRow = { key: string; entity: string; count: number };

/** One reported location: what was found where, and how loudly. */
export type FindingRow = {
	path: string;
	line: number;
	column: number;
	endLine: number;
	endColumn: number;
	severity: 1 | 2;
	rule: string;
	message: string;
	/** What the pair IS (`duplicate` | `partial`), so a row keeps its kind. */
	kind?: string | null;
	pairId?: string;
};

/** One file's stored facts: its stamp plus the opaque blob a reader decodes. */
export type FactRow = { path: string; mtimeMs: number; size: number; fingerprint: string; blob: string };

/** One stored group of duplicates: its members and the anchor the row sits at. */
export type GroupRecord = {
	id: string;
	members: string;
	anchor: string;
};

// WITHOUT ROWID where the primary key IS the table: a fact is one row per file, a
// feature is one row per (file, entity, key), and none of them are ever addressed
// by a rowid. `components_pairs` keeps its rowid — the report iterates it whole.
const DDL = `
CREATE TABLE IF NOT EXISTS manifest (
	path TEXT PRIMARY KEY,
	mtime_ms INTEGER NOT NULL,
	size INTEGER NOT NULL,
	stale INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS facts (
	path TEXT PRIMARY KEY,
	mtime_ms INTEGER NOT NULL,
	size INTEGER NOT NULL,
	fingerprint TEXT NOT NULL,
	blob TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS components_features (
	path TEXT NOT NULL,
	key TEXT NOT NULL,
	entity TEXT NOT NULL,
	count INTEGER NOT NULL,
	PRIMARY KEY (path, key, entity)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS components_features_by_key ON components_features (key);
CREATE TABLE IF NOT EXISTS components_pairs (
	a TEXT,
	b TEXT,
	filter TEXT,
	signals TEXT,
	confidence REAL,
	tier TEXT,
	reason TEXT,
	PRIMARY KEY (a, b)
);
CREATE TABLE IF NOT EXISTS components_findings (
	id INTEGER PRIMARY KEY,
	path TEXT,
	line INTEGER,
	"column" INTEGER,
	end_line INTEGER,
	end_column INTEGER,
	severity INTEGER,
	rule TEXT,
	message TEXT,
	pair_a TEXT,
	pair_b TEXT
);
CREATE INDEX IF NOT EXISTS components_findings_by_file ON components_findings (path);
CREATE TABLE IF NOT EXISTS components_groups (
	id TEXT PRIMARY KEY,
	members TEXT NOT NULL,
	anchor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
	key TEXT PRIMARY KEY,
	value TEXT
);
`;

/**
 * An index written by another schema is DISCARDED, not migrated: every table in
 * it is a cache of a build, and `ensureSchema` can only replay the DDL — an old
 * `components_pairs.signals` would survive as rows nobody can read. `0` is a
 * file that never got a version, which is as foreign as a lower one.
 */
const discardForeign = (file: string): void => {
	if (!databaseExists(file)) return;
	const probe = openSqlite({ file });
	const version = userVersion(probe.db);
	closeQuiet(probe);
	if (version === VERSION) return;
	for (const suffix of ["", "-wal", "-shm"]) rmSync(`${file}${suffix}`, { force: true });
};

/** Open (and create) the index. The parent directory is ours to make. */
const open = (file: string): SqliteHandle => {
	ensureDir(path.dirname(file));
	discardForeign(file);
	const handle = openSqlite({ file });
	ensureSchema(handle.db, { version: VERSION, ddl: DDL });

	return handle;
};

/** One `meta` value, or null when the key was never written. */
const getMeta = (db: Db, key: string): string | null => {
	const row = stmt(db, "SELECT value FROM meta WHERE key = ?").get(key);

	return row ? String(row.value) : null;
};

const setMeta = (db: Db, key: string, value: string): void => {
	stmt(db, "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").run(key, value);
};

const getState = (db: Db): string => getMeta(db, "state") ?? "";
const setState = (db: Db, state: string): void => setMeta(db, "state", state);
const setHeartbeat = (db: Db, ms: number): void => setMeta(db, "heartbeat", String(ms));

const setProgress = (db: Db, progress: Progress): void =>
	setMeta(db, "progress", JSON.stringify({ done: progress.done, total: progress.total, stage: progress.stage }));

const getProgress = (db: Db): Progress | null => {
	const raw = getMeta(db, "progress");
	if (!raw) return null;
	try {
		const value = JSON.parse(raw);

		return { stage: String(value.stage), done: Number(value.done), total: Number(value.total) };
	} catch {
		return null;
	}
};

/** Forget a file completely: the walk no longer sees it, so nothing may remember it. */
const forget = (db: Db, path_: string): void => {
	stmt(db, "DELETE FROM manifest WHERE path = ?").run(path_);
	stmt(db, "DELETE FROM facts WHERE path = ?").run(path_);
	stmt(db, "DELETE FROM components_features WHERE path = ?").run(path_);
};

/**
 * Compare the walk's list with the manifest and say what to do: parse the added
 * ones, re-parse the stale ones, forget the removed ones. One transaction, because
 * a half-updated manifest is a build that thinks it knows a file it does not.
 */
const diffManifest = (db: Db, entries: ScopeEntry[]): { added: string[]; stale: string[]; removed: string[] } => {
	const added: string[] = [];
	const stale: string[] = [];
	const removed: string[] = [];
	const known = new Map<string, { mtime: number; size: number; stale: number }>();
	for (const row of stmt(db, "SELECT path, mtime_ms, size, stale FROM manifest ORDER BY path").all())
		known.set(String(row.path), { mtime: Number(row.mtime_ms), size: Number(row.size), stale: Number(row.stale) });
	const seen = new Set<string>();
	tx(db, () => {
		for (const entry of entries) {
			seen.add(entry.path);
			const prev = known.get(entry.path);
			if (prev === undefined) {
				added.push(entry.path);
				stmt(db, "INSERT INTO manifest (path, mtime_ms, size, stale) VALUES (?, ?, ?, 1)").run(
					entry.path,
					Math.round(entry.mtimeMs),
					entry.size,
				);
				continue;
			}
			// An unchanged file that is still marked stale was queued by a build that
			// died: the marker is the work list, not a guess about mtime.
			if (prev.stale === 1 || prev.mtime !== Math.round(entry.mtimeMs) || prev.size !== entry.size) {
				stale.push(entry.path);
				stmt(db, "UPDATE manifest SET mtime_ms = ?, size = ?, stale = 1 WHERE path = ?").run(
					Math.round(entry.mtimeMs),
					entry.size,
					entry.path,
				);
			}
		}
		for (const path_ of known.keys()) {
			if (seen.has(path_)) continue;
			removed.push(path_);
			forget(db, path_);
		}
	});

	return { added, stale, removed };
};

/** Is there work the manifest knows about? The cheap question `ensure` asks first. */
const hasStale = (db: Db): boolean => stmt(db, "SELECT 1 AS one FROM manifest WHERE stale = 1 LIMIT 1").get() !== undefined;

const clearStale = (db: Db, paths: string[]): void => {
	for (const path_ of paths) stmt(db, "UPDATE manifest SET stale = 0 WHERE path = ?").run(path_);
};

/** Mark EVERY manifest row stale: the index was written under another record
 *  shape, so no stored fact may be reused. `stale = 1` is exactly what
 *  `diffManifest` reads as "re-parse", so the next build parses every file even
 *  though none of them changed. The blobs stay until they are replaced. */
const markAllStale = (db: Db): number => Number(stmt(db, "UPDATE manifest SET stale = 1").run().changes);

const factValues = (row: FactRow) => [row.path, Math.round(row.mtimeMs), row.size, row.fingerprint, row.blob];

const putFacts = (db: Db, rows: FactRow[]): void => {
	insertMany(
		db,
		"INSERT OR REPLACE INTO facts (path, mtime_ms, size, fingerprint, blob) VALUES (?, ?, ?, ?, ?)",
		rows.map(factValues),
	);
};

const FACT_COLUMNS = "path, mtime_ms, size, fingerprint, blob";

const rowOfFact = (row: Record<string, unknown>): FactRow => ({
	path: String(row.path),
	mtimeMs: Number(row.mtime_ms),
	size: Number(row.size),
	fingerprint: String(row.fingerprint),
	blob: String(row.blob),
});

/** The facts of the named files. `IN (…)` is chunked: SQLite's parameter cap is real. */
const factsOf = (db: Db, paths: string[]): FactRow[] => {
	const rows: FactRow[] = [];
	for (let from = 0; from < paths.length; from += QUERY_LIMITS.PARAM_BATCH) {
		const slice = paths.slice(from, from + QUERY_LIMITS.PARAM_BATCH);
		const marks = slice.map(() => "?").join(", ");
		const sql = `SELECT ${FACT_COLUMNS} FROM facts WHERE path IN (${marks}) ORDER BY path`;
		for (const row of stmt(db, sql).all(...slice)) rows.push(rowOfFact(row));
	}

	return rows;
};

/** Every fact, in path order — the feature and compare phases need the whole corpus. */
const allFacts = (db: Db): FactRow[] =>
	stmt(db, `SELECT ${FACT_COLUMNS} FROM facts ORDER BY path`)
		.all()
		.map(rowOfFact);

/** Drop the extracted facts of the named files; the manifest rows go with them. */
const dropFacts = (db: Db, paths: string[]): void => {
	tx(db, () => {
		for (const path_ of paths) forget(db, path_);
	});
};

/** Replace one file's features. The caller owns the transaction. */
const putFeatures = (db: Db, path_: string, rows: SignRow[]): void => {
	stmt(db, "DELETE FROM components_features WHERE path = ?").run(path_);
	insertMany(
		db,
		"INSERT OR REPLACE INTO components_features (path, key, entity, count) VALUES (?, ?, ?, ?)",
		rows.map((row) => [path_, row.key, row.entity, row.count]),
	);
};

/** Which files hold an entity carrying any of these feature keys. */
const featuresOf = (db: Db, keys: string[]): string[] => {
	const paths = new Set<string>();
	for (let from = 0; from < keys.length; from += QUERY_LIMITS.PARAM_BATCH) {
		const slice = keys.slice(from, from + QUERY_LIMITS.PARAM_BATCH);
		const marks = slice.map(() => "?").join(", ");
		for (const row of stmt(db, `SELECT DISTINCT path FROM components_features WHERE key IN (${marks}) ORDER BY path`).all(...slice))
			paths.add(String(row.path));
	}

	return [...paths];
};

/**
 * The rows of the named feature keys — the join the compare phase is built on:
 * every entity that carries one of these features, with its multiplicity.
 */
const featureRows = (db: Db, keys: string[]): SignRow[] => {
	const rows: SignRow[] = [];
	for (let from = 0; from < keys.length; from += QUERY_LIMITS.PARAM_BATCH) {
		const slice = keys.slice(from, from + QUERY_LIMITS.PARAM_BATCH);
		const marks = slice.map(() => "?").join(", ");
		for (const row of stmt(db, `SELECT key, entity, count FROM components_features WHERE key IN (${marks}) ORDER BY key, entity`).all(...slice))
			rows.push({ key: String(row.key), entity: String(row.entity), count: Number(row.count) });
	}

	return rows;
};

/** Every path the manifest knows. A file with no entities still owns feature rows. */
const pathsOf = (db: Db): string[] =>
	stmt(db, "SELECT path FROM manifest ORDER BY path")
		.all()
		.map((row) => String(row.path));

/** Every feature key in the corpus — the compare phase asks for them by the batch. */
const allFeatureKeys = (db: Db): string[] =>
	stmt(db, "SELECT DISTINCT key FROM components_features ORDER BY key").all().map((row) => String(row.key));

/** The stored entities of the named files, as the build wrote them. */
const entitiesOf = (db: Db, paths: string[]): { path: string; entities: unknown[] }[] =>
	factsOf(db, paths).map((fact) => ({ path: fact.path, entities: JSON.parse(fact.blob) }));

const putPairs = (db: Db, rows: PairRecord[]): void => {
	insertMany(
		db,
		"INSERT OR REPLACE INTO components_pairs (a, b, filter, signals, confidence, tier, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
		rows.map((row) => [row.a, row.b, row.filter, row.signals, row.confidence, row.tier, row.reason]),
	);
};

/** Every stored pair, in pair order: the warm run's only source of verdicts. */
const allPairs = (db: Db): PairRecord[] =>
	stmt(db, "SELECT a, b, filter, signals, confidence, tier, reason FROM components_pairs ORDER BY a, b")
		.all()
		.map((row) => ({
			a: String(row.a),
			b: String(row.b),
			filter: String(row.filter),
			signals: String(row.signals),
			confidence: Number(row.confidence),
			tier: row.tier === null ? "" : String(row.tier),
			reason: String(row.reason),
		}));

const clearPairs = (db: Db): void => {
	db.exec("DELETE FROM components_pairs");
};

const putFindings = (db: Db, rows: FindingRecord[]): void => {
	insertMany(
		db,
		'INSERT OR REPLACE INTO components_findings (path, line, "column", end_line, end_column, severity, rule, message, pair_a, pair_b) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
		rows.map((row) => [
			row.path,
			row.line,
			row.column,
			row.endLine,
			row.endColumn,
			row.severity,
			row.rule,
			row.message,
			row.pairA ?? null,
			row.pairB ?? null,
		]),
	);
};

/** The findings of one file, in the order the rule reports them. */
const findingsFor = (db: Db, path_: string): FindingRow[] =>
	stmt(db, 'SELECT line, "column", end_line, end_column, severity, rule, message FROM components_findings WHERE path = ? ORDER BY line, "column", message')
		.all(path_)
		.map((row) => ({
			path: path_,
			line: Number(row.line),
			column: Number(row.column),
			endLine: Number(row.end_line),
			endColumn: Number(row.end_column),
			severity: Number(row.severity) === 2 ? 2 : 1,
			rule: String(row.rule),
			message: String(row.message),
		}));

const clearFindings = (db: Db): void => {
	db.exec("DELETE FROM components_findings");
};

const putGroups = (db: Db, rows: GroupRecord[]): void => {
	insertMany(
		db,
		"INSERT OR REPLACE INTO components_groups (id, members, anchor) VALUES (?, ?, ?)",
		rows.map((row) => [row.id, row.members, row.anchor]),
	);
};

const clearGroups = (db: Db): void => {
	db.exec("DELETE FROM components_groups");
};

/** The groups of the last build, in the order the build wrote them. */
const allGroups = (db: Db): GroupRecord[] =>
	stmt(db, "SELECT id, members, anchor FROM components_groups ORDER BY id")
		.all()
		.map((row) => ({ id: String(row.id), members: String(row.members), anchor: String(row.anchor) }));

export {
	DDL,
	allFacts,
	allFeatureKeys,
	allGroups,
	allPairs,
	clearFindings,
	clearGroups,
	clearPairs,
	clearStale,
	diffManifest,
	dropFacts,
	entitiesOf,
	factsOf,
	featureRows,
	featuresOf,
	findingsFor,
	getMeta,
	getProgress,
	getState,
	hasStale,
	markAllStale,
	open,
	pathsOf,
	putFacts,
	putFeatures,
	putFindings,
	putGroups,
	putPairs,
	setHeartbeat,
	setMeta,
	setProgress,
	setState,
};
export type { Db };
