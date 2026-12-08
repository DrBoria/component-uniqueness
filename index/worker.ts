"use strict";

// THE BUILD: the phases the worker thread runs. The rule's process only spawns it
// (index/workflow.ts) and answers from the database it leaves behind.

import * as path from "node:path";
import { createRequire } from "node:module";

import { groupsOf } from "@md-code/utils/algos";
import { ensureGraph, planBatchesFor } from "@md-code/utils/import-graph";
import { chunkRanges } from "@md-code/utils/parallelism";
import { heapBudget, memoryWatch } from "@md-code/utils/process";
import { SCORING_VERSION } from "@md-code/utils/evidence/scoring";
import { readSource, walk } from "@md-code/utils/fs";
import { hashJson } from "@md-code/utils/hash";
import type { DigestFn, Json } from "@md-code/utils/hash";
import { digest, hashSnapshot } from "@md-code/utils/hash/node";
import { createProfiler } from "@md-code/utils/profiler";
import { stmt, tx as transaction } from "@md-code/utils/index";
import { workerEntry } from "@md-code/utils/chain/node";
import { createProgress } from "@md-code/eslint-plugin/progress";

import {
	canonicalNamesOf,
	corpusOf,
	featureRowsByPath,
	featureRowsOf,
	parseFile,
} from "@md-code/component-uniqueness/corpus";
import { MEMORY_WATCH_STEPS, DEFAULT_SEVERITY } from "@md-code/component-uniqueness/config/defaults";
import {
	CODE,
	DIST_EXTENSIONS,
	HASH_CHARS,
	KIND,
	RECORD_VERSION,
	RULE_ID,
	STATE,
	TOOL,
	recordVersionOf,
} from "@md-code/component-uniqueness/constants";
import type { Match } from "@md-code/component-uniqueness/decision-maker";
import { verdictsOf } from "@md-code/component-uniqueness/filter/index";
import { findingsOf, flatten, pairRows } from "@md-code/component-uniqueness/findings";
import { groupConnectionsOf, groupMessageOf } from "@md-code/component-uniqueness/report/group-message";
import { analyze } from "@md-code/component-uniqueness/report/matchers/index";
import { linksBySignal } from "@md-code/component-uniqueness/report/user-report/data/links";
import { planGroup } from "@md-code/component-uniqueness/report/user-report/data/group-plan";
import type { GroupPlan, PlanFinding } from "@md-code/component-uniqueness/report/user-report/data/group-plan";
import * as pkg from "@md-code/component-uniqueness/package.json";
import { canonNamesNoFile } from "@md-code/component-uniqueness/report/notices";
import { writeReport } from "@md-code/component-uniqueness/report/write";
import { lintedFiles, scopeOf } from "@md-code/eslint-plugin/scope";

import { canonEntriesOf, canonPlanOf } from "./canon";
import type { CanonPlan } from "./canon";
import type { Options } from "./options";
import {
	allFacts,
	clearFindings,
	clearGroups,
	clearPairs,
	clearStale,
	diffManifest,
	dropFacts,
	getMeta,
	getState,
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
} from "./store";
import { storedReport } from "./warm";
import { claimBuild, comparePairs, resolveOptions } from "./workflow";

/** One stored table's row count: the numbers a build reports, without reading a row. */
const rowsIn = (db, table) => Number(stmt(db, `SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0);

/** `path#name` split at the last `#`: the two parts a page place names. */
const splitId = (id) => {
	const at = id.lastIndexOf("#");

	return at < 0 ? { path: id, name: "" } : { path: id.slice(0, at), name: id.slice(at + 1) };
};

/** One component as the page names it: `path#name`, the raw spelling. */
const entityIdOf = (entity: { path: string; name: string }): string => `${entity.path}#${entity.name}`;

/** The page's own identity of one pair finding — the key the page's plan folds. */
const pagePairIdOf = (match: Match): string =>
	`${CODE.Duplicate}:${match.app.path}#${match.app.name}=>${match.canon.path}#${match.canon.name}`;

/** The findings a plan reads: the same fields the page builds from its pair rows. */
const planFindingsOf = (matches: readonly Match[]): PlanFinding[] =>
	matches.map((match) => ({
		id: pagePairIdOf(match),
		kind: KIND.Duplicate,
		score: match.decision.score,
		left: { path: match.app.path, name: match.app.name },
		right: { path: match.canon.path, name: match.canon.name },
	}));

/** The line each entity id sits at, so a group can place its members. */
const entityLinesOf = (matches: readonly Match[]): Map<string, number> => {
	const lines = new Map<string, number>();
	for (const match of matches) {
		lines.set(entityIdOf(match.app), match.app.line ?? 1);
		lines.set(entityIdOf(match.canon), match.canon.line ?? 1);
	}

	return lines;
};

/** One engine group as the `components_groups` row, named after its anchor. */
const groupRecords = (groups: readonly { members: readonly string[]; anchor: string }[]) =>
	groups.map((group) => ({ id: `group:${group.anchor}`, members: JSON.stringify(group.members), anchor: group.anchor }));

/** The source span a component declares: the lines the page reads for its lanes. */
const spanOfEntity = (root: string, entity: { path?: string | null; line?: number | null; endLine?: number | null }) => {
	if (!entity.path) return null;
	const source = readSource(path.join(root, entity.path));
	if (source === null) return null;
	const start = entity.line ?? 1;
	const end = entity.endLine ?? start;
	const lines = source.text.split(/\r?\n/).slice(start - 1, end);

	return { startLine: start, lines };
};

/** The lanes of one pair, resolved with the SAME call the page makes. */
const linksOfPair = (root: string, leftEntity: Match["app"], rightEntity: Match["canon"], decision: Match["decision"]) => {
	const left = spanOfEntity(root, leftEntity);
	const right = spanOfEntity(root, rightEntity);
	if (left === null || right === null) return null;
	const analysis = analyze(leftEntity, rightEntity, decision);

	return linksBySignal(analysis, left, right);
};

// A CANON FOLDER THAT NAMES NO FILE IS A CONFIG ERROR, NOT A CLEAN WORKSPACE: the
// compare phase filters the corpus down to `canon`, and a folder nothing matches
// leaves that filter empty, so the run would report zero findings and exit
// "successfully". Fail the build instead — the rule prints these words on every file.
const requireCanon = (plan: CanonPlan): void => {
	if (plan.missing.length === 0) return;

	throw new Error(canonNamesNoFile(plan.missing, "componentsFolder"));
};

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
	// The shape of the stored records, so a shape change invalidates stored facts.
	recordVersion: number;
	// The version of the scoring engine's arithmetic (it lives in another package).
	scoringVersion: number | string;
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

// The tool's own fingerprint: version, record version, options hash and code hash, joined.
// Those are the four inputs that can change its facts without the file changing.
const toolFingerprint = (args: ToolFingerprintArgs): string =>
	`${args.version}:${args.recordVersion}:${args.scoringVersion}:${hashJson(
		args.options,
		args.chars,
		args.digest,
	)}:${args.hashSnapshot({
		dirs: args.codeDirs,
		exts: args.exts,
		skipDirs: args.skipDirs,
		walk: args.walk,
		platform: args.platform,
		chars: args.chars,
	})}`;

// The tool's OWN build output — the folder `tsc` and the report bundler emit
// into. It is resolved from this package's manifest, never guessed from the cwd,
// and the hash is limited to the suffixes in `DIST_EXTENSIONS`; nothing here
// describes the linted project's files.
const DIST_DIR = path.resolve(
	path.dirname(createRequire(__filename).resolve("@md-code/component-uniqueness/package.json")),
	"dist",
);

/** A typed object as the JSON value `hashJson` takes: the bytes it will hash. */
const asJson = (value: unknown): Json => JSON.parse(JSON.stringify(value)) as Json;

/** What the index was built with: a rebuilt tool must never answer from an older
 *  index, so the version is the fingerprint's first word — and it carries the SCORING
 *  ENGINE'S version too, because the engine lives in another package and a new
 *  arithmetic must rebuild the index. */
const fingerprintOf = (o: Options, plan: CanonPlan): string =>
	toolFingerprint({
		version: pkg.version,
		recordVersion: RECORD_VERSION,
		scoringVersion: SCORING_VERSION,
		options: asJson({
			categories: o.scoring.categories,
			confidence: o.scoring.confidence,
			decision: { threshold: o.scoring.threshold },
			genericTagPartial: o.genericTagPartial,
			groupMinMembers: o.groupMinMembers,
			componentsFolder: o.componentsFolder,
			knownDuplicates: o.knownDuplicates,
			framework: o.framework,
			styleSystem: o.styleSystem,
			tsconfig: o.tsconfig,
			indexPath: o.indexPath,
			indexFile: o.indexFile,
			canon: plan.files,
		}),
		codeDirs: [DIST_DIR],
		exts: DIST_EXTENSIONS,
		skipDirs: [],
		walk,
		platform: process.platform,
		chars: HASH_CHARS,
		digest,
		hashSnapshot,
	});

const runPhases = async (db, o, beat) => {
	const started = Date.now();
	const profiler = createProfiler({ enabled: o.profile });
	// The shared watchdog measures; the sentence a crossed step is reported in is
	// this tool's own.
	heapBudget(o.memory.budgetMb);
	const watch = memoryWatch(o.memory.budgetMb, MEMORY_WATCH_STEPS);
	const noteMemory = (_phase: string): void => {
		for (const _step of watch.note()) {
			// The watchdog only measures: the rule's streams carry ESLint's output and
			// nothing else, so a crossed step is not printed here.
		}
	};
	// What the last build left behind, before this one marks the index as building.
	const prior = getState(db);
	// Builder identity first: a waiter that sees `building` must be able to tell a
	// live build from one whose process died with the index still marked so.
	claimBuild((key, value) => setMeta(db, key, value));
	setState(db, STATE.Building);
	setProgress(db, { stage: "scope", done: 0, total: 0 });
	try {
		// 1. scope: the files ESLint lints, asked ONCE per build; the rule's own
		// entries and the canon folders are both answered from that one list (a canon
		// folder outside the lint root is its own ESLint root).
		const linted = await lintedFiles({ cwd: o.root });
		const plan = await canonPlanOf(o, linted);
		requireCanon(plan);
		// The canon folders join the SAME manifest as the linted files: a folder
		// outside the lint root is indexed on the same terms as one inside it.
		const byPath = new Map<string, Awaited<ReturnType<typeof scopeOf>>[number]>();
		const scoped = await scopeOf({ cwd: o.root, ruleId: RULE_ID, linted });
		// The files ESLint hands this rule: only these can carry a message.
		const reportable = new Set(scoped.map((entry) => entry.path));
		for (const entry of scoped) byPath.set(entry.path, entry);
		for (const entry of await canonEntriesOf(plan.files, o.root)) byPath.set(entry.path, entry);
		const entries = [...byPath.values()].sort((left, right) => left.path.localeCompare(right.path));
		const canonicalNames = canonicalNamesOf(entries, o);
		setMeta(db, "canonNames", JSON.stringify([...canonicalNames]));
		const fingerprint = fingerprintOf(o, plan);
		// AN INDEX WRITTEN UNDER ANOTHER RECORD SHAPE IS OBSOLETE WHOLE: every stored
		// fact came from a record this build does not produce, so the manifest must call
		// every file dirty even though no source changed. A change of OPTIONS alone keeps
		// the record version, so it does not mark anything.
		if (recordVersionOf(getMeta(db, "fingerprint")) !== String(RECORD_VERSION)) markAllStale(db);
		const { added, stale, removed } = diffManifest(db, entries);
		// NOTHING CHANGED AND THE LAST BUILD FINISHED WITH THESE OPTIONS: the stored
		// pairs and findings are still the answer, so the worker answers at once instead
		// of re-running the compare and the report over the same corpus. The diff has
		// just run, so a changed or deleted file is never behind this gate, and a
		// rebuilt tool never serves rows an older build wrote.
		if (
			added.length === 0 &&
			stale.length === 0 &&
			removed.length === 0 &&
			prior === STATE.Ready &&
			getMeta(db, "fingerprint") === fingerprint
		) {
			// THE PAGE IS WRITTEN ON EVERY RUN, warm or not: an `overviewPath` a reader
			// configured is a demand, not a side effect of a rebuild.
			const page = { root: o.root, overviewPath: o.overview === false ? null : o.overview };
			writeReport(page, storedReport(db, o));
			transaction(db, () => {
				setState(db, STATE.Ready);
				setHeartbeat(db, Date.now());
				setProgress(db, { stage: STATE.Ready, done: entries.length, total: entries.length });
			});
			beat(entries.length, entries.length, STATE.Ready);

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
		// THE BATCHES ARE ISLANDS OF THE SHARED IMPORT GRAPH: files that import
		// one another are written together, leaves first; the batch is the one the
		// config names (`memory.chunkFiles`), about 50.
		// The config the rule was given is the config the graph resolves under: the tsconfig's paths,
		// and the aliases a project without a tsconfig declares.
		const graph = ensureGraph({ file: path.join(o.indexDir, "..", "shared", "imports.sqlite"), root: o.root, files: entries.map((entry) => path.resolve(o.root, entry.path)), tsconfig: o.tsconfig, aliases: o.aliases });
		const batches: string[][] = planBatchesFor(graph, todo, Math.max(1, o.memory.chunkFiles)).flatMap((island) => island.parts);
		graph.close();
		// A file the graph does not know (it could not be read) is still written.
		const planned = new Set(batches.flat());
		for (const rel of todo) if (!planned.has(rel)) batches.push([rel]);
		// 2. normalize: only the files the manifest calls new or stale, one transaction per chunk
		let writtenFiles = 0;
		for (const batch of batches) {
			writtenFiles += batch.length;
			profiler.phase("normalize", (meter) =>
				transaction(db, () => {
					for (const rel of batch) {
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
			setProgress(db, { stage: "normalize", done: writtenFiles, total });
			beat(writtenFiles, total, "normalize");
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
				o.knownDuplicates,
			),
		);
		// GROUPS: the shared component rule over the DUPLICATE pairs. The canonical
		// component is the hub (joined to every copy), so it is the group's anchor.
		const engineGroups = groupsOf(
			result.matches
				.filter((match) => match.decision.kind === KIND.Duplicate)
				.map((match) => ({ a: entityIdOf(match.canon), b: entityIdOf(match.app), score: match.decision.score ?? 0 })),
			o.groupMinMembers,
		);
		// THE PAGE'S OWN PLAN: which pairs a group folds and which pair its sentence
		// describes; the rule reads the same plan.
		const planFindings = planFindingsOf(result.matches);
		const lines = entityLinesOf(result.matches);
		// A MESSAGE NEEDS A FILE ESLINT VISITS: the group's one message is filed at its
		// anchor when the linter visits it, else at the first tab that is. A group with
		// no such member has nowhere to print, so it is not stored or drawn.
		const placed: { group: (typeof engineGroups)[number]; plan: GroupPlan; place: string }[] = [];
		// A GROUP WITH NO MEMBER IN THE LINT ROOT STILL OWES ONE MESSAGE: every
		// member of a component group may sit in a canon folder outside the lint
		// root, and ESLint only attaches a message to a file it visits. The message
		// is filed once, at the same deterministic file every member-less finding
		// uses — the run's first linted file in sorted order.
		const statementFile = [...reportable].sort()[0];
		for (const group of engineGroups) {
			const plan = planGroup({ members: group.members, canonical: group.anchor }, planFindings);
			if (plan === null) continue;
			// A GROUP PRINTS AT ITS ANCHOR WHEN ESLINT VISITS IT, ELSE AT THE FIRST
			// MEMBER IT DOES VISIT, ELSE AT THE RUN'S OWN FILE.
			const place =
				[plan.anchor, ...plan.tabs.map((tab) => tab.member)].find((member) => reportable.has(splitId(member).path)) ?? statementFile;
			if (place !== undefined) placed.push({ group, plan, place });
		}
		const plans = placed.map((entry) => entry.plan);
		const groups = placed.map((entry) => entry.group);
		const folded = new Set(plans.flatMap((plan) => plan.foldedIds));
		const groupRows = placed.map(({ plan, place }) => {
			const sources = plan.tabs.flatMap((tab) => {
				const match = result.matches.find((entry) => pagePairIdOf(entry) === tab.pairId);
				if (match === undefined) return [];
				// THE GROUP'S ANCHOR IS THE LEFT SIDE OF EVERY CONNECTION: the page shows
				// it on the left of every tab, so the message states the same file first
				// (`Loading ↔ Badge`, never `Badge ↔ Loading`).
				const anchorFirst = entityIdOf(match.canon) === plan.anchor;
				const leftEntity = anchorFirst ? match.canon : match.app;
				const rightEntity = anchorFirst ? match.app : match.canon;
				const links = linksOfPair(o.root, leftEntity, rightEntity, match.decision);
				if (links === null) return [];

				return [{ leftPath: leftEntity.path, rightPath: rightEntity.path, links }];
			});
			const message = groupMessageOf({ connections: groupConnectionsOf(sources) });
			const at = splitId(place);
			const line = lines.get(place) ?? 1;

			return { path: at.path, line, column: 1, endLine: line, endColumn: 1, severity: DEFAULT_SEVERITY, rule: `${RULE_ID}#${KIND.GroupOfDuplicates}`, message };
		});
		// A PAIR FOLDED INTO A GROUP PRINTS NOTHING: the group row is its only row.
		const findings = [
			...findingsOf(flatten(result.matches.filter((match) => !folded.has(pagePairIdOf(match))))),
			...groupRows,
		];
		transaction(db, () => {
			clearPairs(db);
			// THE COMPARISON IS THE INDEX'S OWN: a pair of two canonical components is
			// still a comparison the tool made, even though no linted file can carry its
			// message. The page draws every pair; the rule prints the findings stored.
			putPairs(db, pairRows(result.matches));
			clearFindings(db);
			clearGroups(db);
			putFindings(db, findings);
			putGroups(db, groupRecords(groups));
			// Which stored pairs the linter can print: the warm run rebuilds the page
			// from this answer, so it draws the same rows the cold run did.
			setMeta(db, "reportable", JSON.stringify([...reportable].sort()));
		});
		const counts = {
			files: files.length,
			canonCount: entities.filter((entity) => entity.canonical).length,
			appCount: entities.length,
		};
		const report = {
			...result,
			...counts,
			matches: result.matches,
			groups,
			parts: [],
		};
		const page = { root: o.root, overviewPath: o.overview === false ? null : o.overview };
		const written = profiler.phase("report", () => writeReport(page, report));
		void written;
		// 6. done: one transaction, so a ready index never means half data
		transaction(db, () => {
			setMeta(db, "builtAt", String(Date.now()));
			setMeta(db, "files", String(files.length));
			setMeta(db, "fingerprint", fingerprint);
			setMeta(db, "profile", JSON.stringify(profiler.rows()));
			setMeta(db, "message", "");
			setState(db, STATE.Ready);
			setHeartbeat(db, Date.now());
			setProgress(db, { stage: STATE.Ready, done: files.length, total: files.length });
		});
		beat(total, total, STATE.Ready);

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

const build = async (raw, beat) => {
	const o = resolveOptions(raw);
	// THE COLD BUILD SAYS IT RUNS: one line on stderr while there is something
	// to build (`progress: false` turns it off); closed when the build is over,
	// whether it ended well or threw.
	const progress = createProgress({ tool: TOOL, enabled: o.progress !== false });
	const beating = (done, total, stage) => {
		progress({ stage, done, total });
		beat(done, total, stage);
	};

	try {
		return await runPhases(open(o.dbFile).db, o, beating);
	} finally {
		progress.end();
	}
};

export { build };
export type BuildOptions = Parameters<typeof build>[0];

workerEntry((data, beat) => build(data, beat), TOOL);
