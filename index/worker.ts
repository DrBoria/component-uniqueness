"use strict";

// THE BUILD: the phases the worker thread runs. The rule's process only spawns it
// (index/workflow.ts) and answers from the database it leaves behind.

import * as path from "node:path";

import { chunkRanges } from "@md-code/utils/parallelism";
import { heapBudget, memoryWatch } from "@md-code/utils/process";
import { readSource, walk } from "@md-code/utils/fs";
import { hashJson, type DigestFn, type Json } from "@md-code/utils/hash";
import { digest, hashSnapshot } from "@md-code/utils/hash/node";
import { createProfiler } from "@md-code/utils/profiler";
import { stmt, tx as transaction } from "@md-code/utils/index";
import { workerEntry } from "@md-code/utils/chain/node";

import {
	canonicalNamesOf,
	corpusOf,
	featureRowsByPath,
	featureRowsOf,
	parseFile,
	scopeEntries,
} from "@md-code/component-uniqueness/corpus";
import { DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import { CODE_SKIP_DIRS, HASH_CHARS, PROFILE_TABLE, STATE, TOOL } from "@md-code/component-uniqueness/constants";
import { verdictsOf } from "@md-code/component-uniqueness/filter/index";
import { findingsOf, flatten, pairRows } from "@md-code/component-uniqueness/findings";
import { indexRunSummary, indexScope } from "@md-code/component-uniqueness/report/notices";
import { writeReports } from "@md-code/component-uniqueness/report/write";

import {
	allFacts,
	clearFindings,
	clearPairs,
	clearStale,
	diffManifest,
	dropFacts,
	getMeta,
	getState,
	open,
	pathsOf,
	putFacts,
	putFeatures,
	putFindings,
	putPairs,
	setHeartbeat,
	setMeta,
	setProgress,
	setState,
} from "./store";
import { claimBuild, comparePairs, resolveOptions } from "./workflow";

/** One stored table's row count: the numbers a build reports, without reading a row. */
const rowsIn = (db, table) => Number(stmt(db, `SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0);

/** The walk a code hash applies: a directory in, the files it lists out. */
type CodeWalk = (dir: string, options: { exts: readonly string[]; ignoreDirs: readonly string[] }) => string[];

/** A content hash of a tree, injected by the caller. */
type CodeHashFn = (options: {
	dirs: readonly string[];
	exts?: readonly string[];
	skipDirs: readonly string[];
	walk: CodeWalk;
	platform: string;
	chars: number;
}) => string;

/** What this tool's fingerprint is computed from. */
type ToolFingerprintArgs = {
	// The version of the tool, so an upgrade invalidates stored facts.
	version: string;
	// The tool's config, hashed with `hashJson`: key order does not matter.
	options: Json;
	// The directories holding the tool's own code.
	codeDirs: readonly string[];
	// Extensions to include from those directories; all files when omitted.
	exts?: readonly string[];
	// Folder names the code walk never descends into.
	skipDirs: readonly string[];
	// The walker that lists the code files.
	walk: CodeWalk;
	// The platform whose path rules spell the snapshot keys.
	platform: string;
	// Hex characters kept of the options hash and the code hash.
	chars: number;
	// The digest the options are hashed with.
	digest: DigestFn;
	// The content hash the code tree is hashed with.
	hashSnapshot: CodeHashFn;
};

// The tool's own fingerprint: version, options hash and code hash, joined.
// Those are the three inputs that can change its facts without the file changing.
const toolFingerprint = (args: ToolFingerprintArgs): string =>
	`${args.version}:${hashJson(args.options, args.chars, args.digest)}:${args.hashSnapshot({
		dirs: args.codeDirs,
		exts: args.exts,
		skipDirs: args.skipDirs,
		walk: args.walk,
		platform: args.platform,
		chars: args.chars,
	})}`;

/** What the index was built with: a changed tuning must not answer from old verdicts. */
const fingerprintOf = (o) =>
	toolFingerprint({
		version: "1",
		options: { weights: o.weights, thresholds: o.thresholds },
		codeDirs: [path.resolve(__dirname, "..")],
		skipDirs: CODE_SKIP_DIRS,
		walk,
		platform: process.platform,
		chars: HASH_CHARS,
		digest,
		hashSnapshot,
	});

/** WALK → PARSE → THE SAME PAIR LOOP, without the index: the catalog and the tests. */
const analyze = async (raw, roots = null) => {
	const o = resolveOptions(raw);
	const all = await scopeEntries(o);
	const entries =
		roots === null
			? all
			: all.filter((entry) =>
					roots.some((root) => entry.path === root || entry.path.startsWith(`${root.replace(/\/+$/, "")}/`)),
				);
	const canonicalNames = canonicalNamesOf(entries, o);
	const entities = entries.flatMap((entry) => parseFile(path.join(o.root, entry.path), entry.path, o, canonicalNames));

	return {
		...verdictsOf(
			entities,
			featureRowsOf(entities),
			(apps, features) => comparePairs(apps, features, o),
			o.componentsFolder,
		),
		rawHtml: [],
		parts: [],
		files: entries.length,
		canonCount: entities.filter((entity) => entity.canonical).length,
		appCount: entities.length,
		candidates: entities,
	};
};

const runPhases = async (db, o, beat) => {
	const started = Date.now();
	const profiler = createProfiler({ enabled: o.profile });
	// The shared watchdog measures; the sentence a crossed step is reported in is
	// this tool's own.
	const budgetMb = heapBudget(o.memory.budgetMb);
	const watch = memoryWatch(o.memory.budgetMb, DEFAULTS.memoryWatchSteps);
	const noteMemory = (phase: string): void => {
		for (const step of watch.note()) process.stderr.write(`${TOOL}: ${Math.round(step * 100)} % of ${budgetMb} MB · phase ${phase}\n`);
	};
	// What the last build left behind, before this one marks the index as building.
	const prior = getState(db);
	// Builder identity first: a waiter that sees `building` must be able to tell a
	// live build from one whose process died with the index still marked so.
	claimBuild((key, value) => setMeta(db, key, value));
	setState(db, STATE.Building);
	setProgress(db, { stage: "scope", done: 0, total: 0 });
	try {
		// 1. scope: every file ESLint lints for this rule, one probe per directory
		const entries = await scopeEntries(o);
		const canonicalNames = canonicalNamesOf(entries, o);
		setMeta(db, "canonNames", JSON.stringify([...canonicalNames]));
		const { added, stale, removed } = diffManifest(db, entries);
		// NOTHING CHANGED AND THE LAST BUILD FINISHED WITH THESE OPTIONS: the stored
		// pairs and findings are still the answer, so the worker answers at once instead
		// of re-running the compare and the report over the same corpus. The diff has
		// just run, so a changed or deleted file is never behind this gate.
		if (added.length === 0 && stale.length === 0 && removed.length === 0 && prior === STATE.Ready && getMeta(db, "fingerprint") === fingerprintOf(o)) {
			transaction(db, () => {
				setState(db, STATE.Ready);
				setHeartbeat(db, Date.now());
				setProgress(db, { stage: STATE.Ready, done: entries.length, total: entries.length });
			});
			beat(entries.length, entries.length, STATE.Ready);
			if (o.progress) console.error(indexScope(entries.length, 0));

			return {
				files: entries.length,
				components: Number(stmt(db, "SELECT COUNT(DISTINCT entity) AS n FROM components_features").get()?.n ?? 0),
				pairs: rowsIn(db, "components_pairs"),
				findings: rowsIn(db, "components_findings"),
				ms: Date.now() - started,
			};
		}
		const todo = [...added, ...stale];
		const total = Math.max(1, todo.length);
		setProgress(db, { stage: "normalize", done: 0, total });
		beat(0, total, "normalize");
		if (o.progress) console.error(indexScope(entries.length, todo.length));
		// 2. normalize: only the files the manifest calls new or stale, one transaction per chunk
		for (const range of chunkRanges(todo.length, o.memory.chunkFiles)) {
			profiler.phase("normalize", (meter) =>
				transaction(db, () => {
					for (const rel of todo.slice(range.from, range.to)) {
						const source = readSource(path.join(o.root, rel));
						if (source === null) {
							dropFacts(db, [rel]);
							continue;
						}
						const facts = parseFile(path.join(o.root, rel), rel, o, canonicalNames, source.text);
						putFacts(db, [
							{
								path: rel,
								mtimeMs: source.mtimeMs,
								size: source.size,
								fingerprint: digest(JSON.stringify(facts), HASH_CHARS),
								blob: JSON.stringify(facts),
							},
						]);
						meter.files(1);
						meter.mbRead(source.size / (1024 * 1024));
					}
				}),
			);
			setHeartbeat(db, Date.now());
			setProgress(db, { stage: "normalize", done: range.to, total });
			beat(range.to, total, "normalize");
			noteMemory("normalize");
		}
		// 3. features: the blocking keys of every stored component
		const { entities } = corpusOf(allFacts(db));
		const rowsByPath = featureRowsByPath(entities);
		const files = pathsOf(db);
		for (const range of chunkRanges(files.length, o.memory.chunkFiles)) {
			transaction(db, () => {
				for (const rel of files.slice(range.from, range.to)) {
					putFeatures(db, rel, rowsByPath.get(rel) ?? []);
					clearStale(db, [rel]);
				}
			});
			setHeartbeat(db, Date.now());
			noteMemory("features");
		}
		// 4. compare → filter → clusters, then 5. report + one verdict list
		const result = profiler.phase("compare", () =>
			verdictsOf(
				entities,
				featureRowsOf(entities),
				(apps, features) => comparePairs(apps, features, o),
				o.componentsFolder,
			),
		);
		const findings = findingsOf(flatten(result.matches));
		transaction(db, () => {
			clearPairs(db);
			putPairs(db, pairRows(result.matches));
			clearFindings(db);
			putFindings(db, findings);
		});
		const counts = {
			files: files.length,
			canonCount: entities.filter((entity) => entity.canonical).length,
			appCount: entities.length,
		};
		const catalog = profiler.phase("report", () => writeReports(o, { ...result, ...counts }));
		if (o.progress)
			console.error(
				indexRunSummary({ files: files.length, components: entities.length, pairs: result.matches.length, catalog }),
			);
		// 6. done: one transaction, so a ready index never means half data
		transaction(db, () => {
			setMeta(db, "builtAt", String(Date.now()));
			setMeta(db, "files", String(files.length));
			setMeta(db, "fingerprint", fingerprintOf(o));
			setMeta(db, "profile", JSON.stringify(profiler.rows()));
			setMeta(db, "message", "");
			setState(db, STATE.Ready);
			setHeartbeat(db, Date.now());
			setProgress(db, { stage: STATE.Ready, done: files.length, total: files.length });
		});
		beat(total, total, STATE.Ready);
if (o.profile) console.error(profiler.render(PROFILE_TABLE));

		return {
			files: files.length,
			components: entities.length,
			pairs: result.matches.length,
			findings: findings.length,
			ms: Date.now() - started,
		};
	} catch (err) {
		try {
			transaction(db, () => {
				setMeta(db, "message", err?.message ?? String(err));
				setState(db, STATE.Failed);
				setHeartbeat(db, Date.now());
			});
		} catch {
			// The index is already broken; the original error is the one to report.
		}
		throw err;
	}
};

const build = async (raw, beat) => runPhases(open(resolveOptions(raw).dbFile).db, resolveOptions(raw), beat);

export { analyze, build };
export type BuildOptions = Parameters<typeof build>[0];

workerEntry((data, beat) => build(data, beat));
