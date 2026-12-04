"use strict";

// THE INDEX: options, the one pair loop, the build lifecycle and the rule's two
// answers. `store.ts` is every line of SQL and `worker.ts` the thread entry; the
// corpus is `corpus.ts`, the verdict pipeline `filter/index.ts`, the artifact
// `report/write.ts`.

import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { createChain } from "@md-code/utils/chain";
import type { Chain, Json, Outcome, Progress } from "@md-code/utils/chain";
import { canonicalRoot } from "@md-code/utils/fs";
import { isCliEntry } from "@md-code/utils/process";
import type { SignRow } from "./store";

import { DEFAULT_MEMORY, DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import {
	canSeeCanon,
	normalizeFolders,
	resolveFramework,
	resolveStyleSystem,
} from "@md-code/component-uniqueness/config/paths";
import {
	CATALOG_FILE,
	ESLINT_SCRIPT,
	INDEX_DIR,
	INDEX_FILE,
	REPORTS_DIR,
	STATE,
	STATE_COLD,
	TOOL,
	isIndexState,
} from "@md-code/component-uniqueness/constants";
import type { EnsureState, IndexState } from "@md-code/component-uniqueness/constants";
import { corpusOf, featureKeysOf, featureRowsOf, parseFile } from "@md-code/component-uniqueness/corpus";
import { decide } from "@md-code/component-uniqueness/decision-maker";
import { verdictsOf } from "@md-code/component-uniqueness/filter/index";
import { descriptorOf, descriptorsFor, flatten } from "@md-code/component-uniqueness/findings";
import { matchSignals } from "@md-code/component-uniqueness/matcher";
import { getFrameworkMatcher } from "@md-code/component-uniqueness/matcher/framework";
import {
	allFacts,
	featureRows,
	findingsFor,
	getMeta,
	getProgress,
	getState,
	hasStale,
	open,
} from "./store";
import { inWorkerThread, nodeAdapter } from "@md-code/utils/chain/node";

const strings = (value) => (Array.isArray(value) ? value.map(String) : []);
const recordOf = (value) => (value !== null && typeof value === "object" ? value : {});
const asJson = (value): Json => JSON.parse(JSON.stringify(value));
const atRoot = (root, value) => (path.isAbsolute(value) ? value : path.resolve(root, value));

/** What `ensure` answers the rule: the database, or why there is nothing to read. */
type EnsureOutcome = {
	state: EnsureState;
	db?: ReturnType<typeof open>["db"];
	progress?: Progress | null;
	message?: string;
};

/** THE OPTIONS, resolved once by the rule and re-resolved by the worker. */
const resolveOptions = (input) => {
	const s = recordOf(input);
	const root = canonicalRoot(String(s.root ?? process.cwd()));
	const indexDir = atRoot(root, INDEX_DIR);
	const memory = recordOf(s.memory);
	// The rule resolves once and the worker re-resolves what it was handed: the page
	// therefore arrives already resolved, as `overview`, and must survive the second pass.
	const overviewPath = s.overviewPath ?? s.overview;

	return {
		root,
		indexDir,
		dbFile: path.join(indexDir, INDEX_FILE),
		catalogFile: path.join(atRoot(root, REPORTS_DIR), CATALOG_FILE),
		overview: overviewPath ? atRoot(root, String(overviewPath)) : false,
		progress: s.progress !== false,
		profile: s.profile === true,
		componentsFolder: normalizeFolders(s.componentsFolder),
		framework: resolveFramework(s.framework),
		styleSystem: resolveStyleSystem(s.styleSystem),
		tsconfig: s.tsconfig ? atRoot(root, String(s.tsconfig)) : null,
		weights: { ...DEFAULTS.weights, ...recordOf(s.weights) },
		thresholds: { ...DEFAULTS.thresholds, ...recordOf(s.thresholds) },
		memory: {
			budgetMb: Number(memory.budgetMb ?? DEFAULT_MEMORY.budgetMb),
			chunkFiles: Math.max(1, Number(memory.chunkFiles ?? DEFAULT_MEMORY.chunkFiles)),
		},
		builderLivenessMs: Math.max(1, Number(s.builderLivenessMs ?? DEFAULTS.builderLivenessMs)),
	};
};

/** THE ONE PAIR LOOP: candidate × canonical, through matcher and decision-maker.
 * `canSeeCanon` is the only rule about WHICH canonical a path may duplicate. */
const comparePairs = (entities, features: SignRow[], o) => {
	const byId = new Map<string, number>();
	entities.forEach((entity, i) => byId.set(entity.id, i));
	const byKey = new Map<string, string[]>();
	const keysById = new Map<string, Set<string>>();
	for (const row of features) {
		byKey.set(row.key, [...(byKey.get(row.key) ?? []), row.entity]);
		keysById.set(row.entity, new Set([...(keysById.get(row.entity) ?? []), row.key]));
	}
	const canonNames = new Set(entities.filter((entity) => entity.canonical).map((entity) => entity.name));
	const frameworkMatcher = getFrameworkMatcher(o.framework);
	const matches = [];
	for (const app of entities) {
		const near = new Set<string>();
		for (const key of keysById.get(app.id) ?? []) for (const id of byKey.get(key) ?? []) near.add(id);
		for (const id of near) {
			const canon = entities[byId.get(id) ?? -1];
			if (canon === undefined || !canon.canonical || canon.id === app.id) continue;
			if (canon.path === app.path && canon.name === app.name) continue;
			if (!canSeeCanon(app.path, canon.path, o.componentsFolder)) continue;
			const matched = matchSignals(app, canon, {
				canonNames,
				frameworkMatcher,
				weights: o.weights,
				thresholds: o.thresholds,
			});
			if (matched.pruned) continue;
			const decision = decide(app, canon, { signals: matched.signals, weights: o.weights, thresholds: o.thresholds });
			if (!decision.tier) continue;
			matches.push({ app, canon, decision, tier: decision.tier, reason: decision.reason });
		}
	}

	return matches;
};

// ENSURE: THE FILE THE RULE OPENS

/** The worker that runs the phases lives beside this file, in the build too. */
const WORKER_URL = new URL("./worker.js", pathToFileURL(__filename));

// ONE CHAIN PER PROCESS, ONE HANDLE BESIDE IT — see the eu workflow for why: the
// first call builds and (in the CLI) waits for the worker's signal, every later
// call gets the same answer, and an editor never blocks on a build.
type Session = {
	file: string;
	handle: ReturnType<typeof open>;
	chain: Chain<unknown> | null;
	close(): void;
};

let session: Session | null = null;

/** One handle per process — ESLint calls the rule once per file. */
const openDb = (o) => {
	if (session === null || session.file !== o.dbFile) {
		session?.close();
		const handle = open(o.dbFile);
		session = { file: o.dbFile, handle, chain: null, close: () => handle.close() };
	}

	return session.handle.db;
};

/** The state a stored meta row means: anything but the three known words is a cold index. */
const stateOf = (db): IndexState | typeof STATE_COLD => {
	const state = getState(db);

	return isIndexState(state) ? state : STATE_COLD;
};

const chainOf = (o: Session, options): Chain<unknown> => {
	if (o.chain === null) {
		o.chain = createChain<unknown>({
			mode: isCliEntry(process.argv[1], ESLINT_SCRIPT) ? "sync" : "async",
			adapter: nodeAdapter,
			job: { workerUrl: WORKER_URL, data: () => asJson(options) },
		});
	}

	return o.chain;
};

// ═══ THE BUILDER: WHO OWNS THE BUILD, AND IS THAT PROCESS STILL THERE ═══════
// The index says `building` and the worker writes a heartbeat while it works. A
// waiter must tell a live builder from one whose process died with the index
// still marked `building` — a fact, not a clock: the builder's pid, whether that
// pid is a running process, and the age of its last beat. A dead builder's
// `building` index will never finish, so the waiter starts its own build; a live
// one is left alone and waited for.
//
// `builderLivenessMs` is a knob, not a limit on the build: it only ages a
// heartbeat that stopped. A build that is still running keeps writing one, and a
// builder whose PROCESS is gone is caught at once — the window exists for a pid
// that a different process has since taken over.

/** One `meta` value of the index database, or null when the key was never written. */
type Meta = (key: string) => string | null;
/** The build the index names: which process owns it, and when it last beat. */
type Builder = { pid: number; heartbeat: number };

/** The `code` of a thrown system error, or "" when it carries none. */
const codeOf = (error: unknown): string =>
	typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

/** Is this pid a living process? `EPERM` means it exists and belongs to someone else. */
const processAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);

		return true;
	} catch (error) {
		return codeOf(error) === "EPERM";
	}
};

/** The builder the index names, or null when no worker ever claimed the build. */
const builderOf = (meta: Meta): Builder | null => {
	const pid = Number(meta("pid") ?? "");
	const heartbeat = Number(meta("heartbeat") ?? "");

	return Number.isInteger(pid) && pid > 0 && Number.isFinite(heartbeat) && heartbeat > 0 ? { pid, heartbeat } : null;
};

/** A build whose process is gone, or whose heartbeat stopped, will never finish. */
const builderAlive = (
	builder: Builder | null,
	livenessMs: number = DEFAULTS.builderLivenessMs,
	now: number = Date.now(),
): boolean => builder !== null && processAlive(builder.pid) && now - builder.heartbeat <= livenessMs;

/** The builder's own claim, written before the first phase: pid, then the beat. */
const claimBuild = (set: (key: string, value: string) => void): void => {
	set("pid", String(process.pid));
	set("heartbeat", String(Date.now()));
};

/** What the worker reported, as the word the rule answers with. */
const reportedState = (outcome: Outcome<unknown>): EnsureState =>
	outcome.state === "ready" ? STATE.Ready : outcome.state === "failed" ? STATE.Failed : STATE.Building;

const outcomeOf = (outcome: Outcome<unknown>, db): EnsureOutcome => ({
	state: reportedState(outcome),
	db,
	progress: getProgress(db),
	message: outcome.message,
});

/** Ready / building / failed. In the CLI the chain builds once and this call waits
 * for its worker's signal; outside the CLI the build runs in the background and
 * the answer is "building". A build a LIVING process owns is answered at once; an
 * index left `building` by a builder that is gone is rebuilt by this process. */
const ensure = (raw): EnsureOutcome => {
	const o = resolveOptions(raw);
	let db: ReturnType<typeof open>["db"];
	try {
		db = openDb(o);
	} catch (err) {
		return { state: STATE.Failed, message: err?.message ? err.message : String(err) };
	}
	const state = stateOf(db);
	const building: EnsureOutcome = { state: STATE.Building, db, progress: getProgress(db) };
	if (inWorkerThread())
		return state === STATE.Ready || state === STATE.Failed ? { state, db, progress: getProgress(db) } : building;
	if (session === null) return { state: STATE.Failed, message: "the index session was not opened" };
	const chain = chainOf(session, o);
	if (!isCliEntry(process.argv[1], ESLINT_SCRIPT)) {
		if (state === STATE.Ready && !hasStale(db)) return { state: STATE.Ready, db, progress: getProgress(db) };
		// A build this process started, or one a living process owns, is the one to
		// wait for. An index left `building` by a builder that is gone will never
		// become ready by waiting, so this process builds it itself.
		const live = builderAlive(builderOf((key) => getMeta(db, key)), o.builderLivenessMs);
		if (state === STATE.Building && (chain.state() === "running" || live)) return building;
		if (state === STATE.Failed) return { state: STATE.Failed, db, progress: getProgress(db) };
		void chain.run();

		return building;
	}
	// The CLI does not answer from the database on its own: only the worker's diff
	// knows whether a file was changed or deleted, so the chain always runs and the
	// worker decides. It is one chain per process, so this is one start, not one per rule.
	const outcome = chain.run();
	if (outcome instanceof Promise) return { state: STATE.Failed, message: "the synchronous chain returned a promise" };

	return outcomeOf(outcome, db);
};

/** The stored findings of one file, ready for `context.report`. */
const findingsOfFile = (db, rel) => findingsFor(db, rel).map((row) => descriptorOf(row));

/** The editor's answer: the live file against the corpus, through the same loop. */
const findingsLive = (raw, db, rel, text) => {
	const o = resolveOptions(raw);
	let live: ReturnType<typeof parseFile> = [];
	try {
		live = parseFile(
			path.join(o.root, rel),
			rel,
			o,
			new Set(strings(JSON.parse(getMeta(db, "canonNames") ?? "[]"))),
			text,
		);
	} catch {
		return [];
	}
	const entities = [...corpusOf(allFacts(db), rel).entities, ...live];
	const known = new Set(entities.map((entity) => entity.id));
	const keys: string[] = [...new Set(live.flatMap((entity) => featureKeysOf(entity)))];
	const features: SignRow[] = [
		...featureRows(db, keys).filter((row) => known.has(row.entity)),
		...featureRowsOf(live),
	];
	const { matches } = verdictsOf(entities, features, (apps, rows) => comparePairs(apps, rows, o), o.componentsFolder);
	const flat = flatten(matches).filter((match) => match.a.sourceFile === rel || match.b.sourceFile === rel);

	return descriptorsFor(flat, rel);
};

export { claimBuild, comparePairs, ensure, findingsOfFile as findingsFor, findingsLive, openDb, resolveOptions };

export type { EnsureOutcome };
