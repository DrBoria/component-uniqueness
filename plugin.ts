"use strict";

// packages/component-uniqueness/plugin.ts — the CU product's self-description
// (§1.4, step 2: "the product describes itself"): the namespace, the rule meta,
// `compileConfig` (config + the shared L1 payload + the namespace layer hashes
// + the normalizer tap) and `runSaga` (filter → matcher → decision-maker → report).
//
// The tap and the filters are real calls; the layer hashes (L2..L4 through
// `cuLayerHashes`, L1 through `cuNormalizeLayerPayload`) are computed here over
// the product's own constants (the defaults in config/schema.ts).

import type { SagaOutput, SagaRulePlugin, SagaStreamContext } from "@md-code/eslint-plugin/rule/types";
import { matchPairsInBatches } from "@md-code/eslint-plugin/rule/pair-matching";
import type { PairMatchStageResult } from "@md-code/eslint-plugin/rule/pair-matching";
import { folderLayerOf, folderScanRoots, normalizeFolders } from "@md-code/eslint-plugin/paths";
import { pairsFromIndex } from "@md-code/utils/csr/pair-selection";
import type { SelectedPair } from "@md-code/utils/csr/pair-selection";
import { encodeMatchBlob } from "@md-code/utils/match/blob";
import type { Observation } from "@md-code/utils/evidence/scoring";
import { cuNormalizerTap } from "./normalize/tap.js";
import type { CuRecordForm } from "./normalize/tap.js";
import { cuPostingsOfForm } from "./normalize/keys.js";
import * as ownerPartFilter from "./filter/owner-part.js";
import * as usagesFilter from "./filter/usages.js";
import * as knownDuplicatesFilter from "./filter/known-duplicates.js";
import * as sameImportFilter from "./filter/same-import.js";
import type { SameImportVerdict } from "./filter/same-import.js";
import { decideCu, verdictsOf } from "./decision-maker/decide.js";
import { formatCuReport, pairKeyOf } from "./report/format.js";
import type { CuCutForms } from "./report/format.js";
import { renderReportHtml } from "@md-code/component-uniqueness/report/page";
import { registerReportPageRenderer } from "@md-code/eslint-plugin/report/html";

import { CU_CONFIG_KEYS, CU_DEFAULT_CONFIG, CU_DEFAULT_POLICY, CU_META, CU_NAMESPACE } from "./config/schema.js";
import type { CuConfig, CuOptions } from "./config/schema.js";
import { cuLayerHashes, cuNormalizeLayerPayload } from "./config/layers.js";

const cuOptionsOf = (options: readonly CuOptions[]): CuOptions => {
	const first = options[0];
	return first === undefined ? {} : first;
};

const CU_HTML_VIEW_MODULE = "@md-code/component-uniqueness/report/page";

registerReportPageRenderer(CU_HTML_VIEW_MODULE, (_viewModule, payload) => renderReportHtml(payload));

const cuConfigOf = (options: readonly CuOptions[], rootDir: string): CuConfig => {
	const raw = cuOptionsOf(options);
	const threshold = raw.threshold ?? CU_DEFAULT_POLICY.threshold;
	return {
		weights: { ...CU_DEFAULT_POLICY.weights, ...raw.weights },
		ruleWeights: { ...CU_DEFAULT_POLICY.ruleWeights, ...raw.ruleWeights },
		threshold,
		confidence: { ...CU_DEFAULT_POLICY.confidence, ...raw.confidence },
		normalizeVersion: raw.normalizeVersion ?? CU_DEFAULT_CONFIG.normalizeVersion,
		framework: raw.framework ?? CU_DEFAULT_CONFIG.framework,
		capabilities: raw.capabilities ?? CU_DEFAULT_CONFIG.capabilities,
		indexSpecVersion: raw.indexSpecVersion ?? CU_DEFAULT_CONFIG.indexSpecVersion,
		dfEpoch: raw.dfEpoch ?? CU_DEFAULT_CONFIG.dfEpoch,
		matchVersion: raw.matchVersion ?? CU_DEFAULT_CONFIG.matchVersion,
		filters: raw.filters ?? CU_DEFAULT_CONFIG.filters,
		ignoredMembers: raw.ignoredMembers ?? CU_DEFAULT_CONFIG.ignoredMembers,
		knownDuplicates: raw.knownDuplicates ?? CU_DEFAULT_CONFIG.knownDuplicates,
		componentsFolder: normalizeFolders(rootDir, raw.componentsFolder ?? CU_DEFAULT_CONFIG.componentsFolder),
		policyVersion: raw.policyVersion ?? CU_DEFAULT_CONFIG.policyVersion,
		minPartSize: raw.minPartSize ?? CU_DEFAULT_POLICY.minPartSize,
		containmentThreshold: raw.containmentThreshold ?? CU_DEFAULT_POLICY.containmentThreshold,
		scoringVersion: CU_DEFAULT_CONFIG.scoringVersion,
		unfoldDepth: raw.unfoldDepth ?? CU_DEFAULT_CONFIG.unfoldDepth,
		treeNodes: raw.treeNodes ?? CU_DEFAULT_CONFIG.treeNodes,
		literalDepth: raw.literalDepth ?? CU_DEFAULT_CONFIG.literalDepth,
		literalCount: raw.literalCount ?? CU_DEFAULT_CONFIG.literalCount,
	};
};

const cuPayloadOf = (config: CuConfig) => ({
	normalizeVersion: config.normalizeVersion,
	framework: config.framework,
	capabilities: config.capabilities,
	indexSpecVersion: config.indexSpecVersion,
	keySpec: CU_CONFIG_KEYS,
	dfEpoch: config.dfEpoch,
	matchVersion: config.matchVersion,
	filters: config.filters,
	ignoredMembers: config.ignoredMembers,
	knownDuplicates: config.knownDuplicates,
	componentsFolder: config.componentsFolder,
	policyVersion: config.policyVersion,
	weights: config.weights,
	ruleWeights: config.ruleWeights,
	threshold: config.threshold,
	confidence: config.confidence,
	minPartSize: config.minPartSize,
	containmentThreshold: config.containmentThreshold,
	unfoldDepth: config.unfoldDepth,
	treeNodes: config.treeNodes,
	literalDepth: config.literalDepth,
	literalCount: config.literalCount,
});

export const cuPlugin: SagaRulePlugin<CuOptions, CuConfig> = {
	namespace: CU_NAMESPACE,
	meta: CU_META,
	htmlViewModule: CU_HTML_VIEW_MODULE,
	compileConfig: (options, _settings, rootDir) => {
		const config = cuConfigOf(options, rootDir);
		return {
			config,
			tsconfig: cuOptionsOf(options).tsconfig ?? null,
			layers: cuLayerHashes(cuPayloadOf(config)),
			normalizeLayer: cuNormalizeLayerPayload(cuPayloadOf(config)),
			normalizerTap: {
				namespace: CU_NAMESPACE,
				needsTypeChecker: true,
				markupLimits: (config) => ({
					unfoldDepth: config.unfoldDepth,
					treeNodes: config.treeNodes,
					literalDepth: config.literalDepth,
					literalCount: config.literalCount,
				}),
				extract: (file, checker, config, resolutions) => cuNormalizerTap.extract(file, checker, config, resolutions),
			},
			reindexFromStream1: (_recordId: number, form: unknown, runConfig: CuConfig) => cuPostingsOfForm(form, runConfig),
			// Canonical folder options that escape the lint root join the scan scope
			// as absolute scan roots; inside-root folders add nothing.
			scanRoots: folderScanRoots(rootDir, config.componentsFolder ?? []),
		};
	},
	runSaga: (stream: SagaStreamContext<CuConfig>): SagaOutput => {
		const pairs = runCuFilterStage(stream);
		const cutPairs = sameImportPairsOf(stream, pairs);
		stream.addDerivedKeys([]);
		const { matchesDelta, freshMatches, cutForms } = runCuMatchStage(stream, pairs, cutPairs);
		// The decision-maker reads the fresh payloads of this run and, for a cached
		// match, the cache row of that pair (§1.4 step 6).
		const decideCount = { value: 0 };
		const { verdicts, findings } = decideCu(stream, pairs, decideCount, freshMatches);
		const { diagnostics, htmlPayload } = formatCuReport(stream, findings, freshMatches, cutForms);
		return { matchesDelta, verdictsDelta: verdictsOf(verdicts), diagnostics, htmlPayload };
	},
};

/**
 * The pairs the same-import filter names (§2.6 step 6): each surviving pair is
 * tested against the shared `EdgeCSR` — when both records' files hold `call`/
 * `framework` edges to the same interned target, the pair is cut through
 * `normalize/cut.ts` (the pair itself always proceeds; `sameImportFilter.test`),
 * and the shared component's expanded subtree is cut from both records' forms.
 * The cut pair's forms are computed once here, before the matcher stage.
 */
const sameImportPairsOf = (stream: SagaStreamContext<CuConfig>, pairs: readonly SelectedPair[]): CuCutPair[] => {
	const cutPairs: CuCutPair[] = [];
	for (const pair of pairs) {
		const verdict: SameImportVerdict = sameImportFilter.test(stream.recordMeta, pair.a, pair.b, stream.edges);
		if (verdict.sharedTargets.length === 0) continue;
		const storedA = stream.readBlob<CuRecordForm>(pair.a);
		const storedB = stream.readBlob<CuRecordForm>(pair.b);
		if (storedA === null || storedB === null) continue;
		const [formA, formB] = sameImportFilter.cutPairForms(storedA, storedB, verdict.sharedTargets);
		cutPairs.push({ pair, formA, formB });
	}

	return cutPairs;
};

/** One surviving pair, decided by the same-import filter and cut before matching. */
interface CuCutPair {
	readonly pair: SelectedPair;
	readonly formA: CuRecordForm;
	readonly formB: CuRecordForm;
}

/**
 * The pairs the same-import filter names (§2.6 step 6): for every surviving pair,
 * `sameImportFilter.test` reads the shared `EdgeCSR` — both records' files hold
 * `call`/`framework` edges to the SAME interned target — and the pair is cut. The
 * pair itself always proceeds; the cut replaces the two records' expanded shared
 * subtrees with their usage wrappers (`normalize/cut.ts`), so the matcher and the
 * report compare only what each record owns. The pair with no shared import rides
 * unchanged through `matchPairsInBatches`.
 */
const runCuMatchStage = (
	stream: SagaStreamContext<CuConfig>,
	pairs: readonly SelectedPair[],
	cutPairs: readonly CuCutPair[],
): PairMatchStageResult & { readonly cutForms: ReadonlyMap<string, CuCutForms> } => {
	// ONE entry per cut pair, keyed by the unordered pair (`report/format.ts`):
	// every pair of a record gets its OWN cut, so a record in many pairs with
	// different shared sets never loses the cut a previous pair wrote.
	const cutForms = new Map<string, CuCutForms>();
	for (const cut of cutPairs) {
		cutForms.set(pairKeyOf(cut.pair.a, cut.pair.b), {
			recordA: cut.pair.a,
			formA: cut.formA,
			recordB: cut.pair.b,
			formB: cut.formB,
		});
	}
	// A cached match only counts when BOTH records' form hashes are current
	// (§3.2 rule 2): a cut pair whose row was kept under an older form is
	// recomputed like any other cut pair.
	const allCutMatchesCached =
		cutPairs.every((entry) => {
			const metaA = stream.recordMeta(entry.pair.a);
			const metaB = stream.recordMeta(entry.pair.b);
			return metaA !== null && metaB !== null && stream.readCachedMatches(entry.pair.a, entry.pair.b, metaA.formHash, metaB.formHash) !== null;
		});
	if (cutPairs.length === 0 || allCutMatchesCached) {
		// A cut pair whose match is already cached keeps that cache row: for a cut
		// pair the cache row IS its cut match, no worker runs.
		return { ...matchPairsInBatches(stream, pairs, MATCHER_MODULE, MATCHER_EXPORT), cutForms };
	}
	// A cut pair travels through the SAME workers, but its chunk already carries the
	// two forms — the match worker takes a chunk as-is when `formA`/`formB` are on it,
	// so the worker never decodes the stored full form of the cut pair. `plain` are
	// the pairs that were NOT cut — keyed by the pair, not by the record: a pair
	// without shared imports is matched even when one of its records was cut in
	// another pair.
	const plain = pairs.filter((pair) => !cutForms.has(pairKeyOf(pair.a, pair.b)));
	const results = stream.runInMatchWorkers<CutMatchChunk, CutMatchOut | null>(
		MATCHER_MODULE,
		cutPairs.map(chunkOfCutPair),
		{
			exportName: MATCHER_EXPORT,
		},
	);
	const stage = matchPairsInBatches(stream, plain, MATCHER_MODULE, MATCHER_EXPORT);
	const cutMatches = collectCutMatches(stream, cutPairs, results);

	return {
		matchesDelta: [...(stage.matchesDelta ?? []), ...cutMatches.delta],
		freshMatches: new Map([...stage.freshMatches, ...cutMatches.fresh]),
		cutForms,
	};
};

/** One cut pair's chunk: the pair's ids and its two CUT forms. */
interface CutMatchChunk {
	readonly recordA: number;
	readonly recordB: number;
	readonly formA: CuRecordForm;
	readonly formB: CuRecordForm;
}

/** One cut pair's worker answer: the observations the categories carried out. */
interface CutMatchOut {
	readonly recordA: number;
	readonly recordB: number;
	readonly observations: readonly Observation[];
}

/** The matcher module and its export, one place (`matchPairsInBatches` takes them). */
const MATCHER_MODULE = "@md-code/component-uniqueness/matcher/run";
const MATCHER_EXPORT = "runCuMatcher";

const chunkOfCutPair = (entry: CuCutPair): CutMatchChunk => ({
	recordA: entry.pair.a,
	recordB: entry.pair.b,
	formA: entry.formA,
	formB: entry.formB,
});

/** One cut pair's delta entry shape (the `SagaOutput["matchesDelta"]` element). */
interface MatchDeltaEntry {
	readonly recordA: number;
	readonly recordB: number;
	readonly formHashA: bigint;
	readonly formHashB: bigint;
	readonly payload: Uint8Array;
}

/** Encode the cut pairs' answers into the run's match delta and payload lookup. */
const collectCutMatches = (
	stream: SagaStreamContext<CuConfig>,
	cutPairs: readonly CuCutPair[],
	results: readonly (CutMatchOut | null)[],
): {
	readonly delta: readonly MatchDeltaEntry[];
	readonly fresh: ReadonlyMap<string, Uint8Array>;
} => {
	const delta: MatchDeltaEntry[] = [];
	const fresh = new Map<string, Uint8Array>();
	for (let position = 0; position < cutPairs.length; position += 1) {
		const entry = cutPairs[position];
		const result = results[position];
		if (entry === undefined || result === null) continue;
		const metaA = stream.recordMeta(entry.pair.a);
		const metaB = stream.recordMeta(entry.pair.b);
		if (metaA === null || metaB === null) continue;
		const payload = encodeMatchBlob(result.observations);
		fresh.set(`${entry.pair.a}:${entry.pair.b}`, payload);
		delta.push({
			recordA: entry.pair.a,
			recordB: entry.pair.b,
			formHashA: metaA.formHash,
			formHashB: metaB.formHash,
			payload,
		});
	}

	return { delta, fresh };
};

/**
 * The canonical-folder orientation of one selected pair (§2.4): the oriented
 * pair carries `a` = app (the side that may duplicate) and `b` = canon (the
 * canonical reference the duplicate is measured against).
 *
 * With no canonical folder declared (`componentsFolder` empty) the pair stays
 * unchanged — CU compares every selected pair. With folders declared:
 * - a record outside every folder (layer -1) is the app, the record inside is
 *   the canon;
 * - two records on different canonical layers: the higher layer index (the
 *   inner folder) is the app, the lower one the canon.
 *
 * `null` drops the pair: one record has no metadata, or both records sit
 * outside every folder / on the very same canonical layer — a record is never
 * a duplicate of another record on its own layer.
 */
const orientedPairOf = (
	stream: SagaStreamContext<CuConfig>,
	pair: SelectedPair,
): SelectedPair | null => {
	const folder = stream.config.componentsFolder;
	if (folder.length === 0) return pair;
	const metaA = stream.recordMeta(pair.a);
	const metaB = stream.recordMeta(pair.b);
	if (metaA === null || metaB === null) return null;
	const layerA = folderLayerOf(metaA.fileKey, folder);
	const layerB = folderLayerOf(metaB.fileKey, folder);
	if (layerA === layerB) return null;
	if (layerA === -1) return { a: pair.a, b: pair.b };
	if (layerB === -1) return { a: pair.b, b: pair.a };
	return layerA > layerB ? { a: pair.a, b: pair.b } : { a: pair.b, b: pair.a };
};

/**
 * The filter stage of the CU product: selected pairs over the posting index, then
 * the three CU filters, in the order the filters are declared.
 *
 * - `pairsFromIndex` builds the pairs over the shared `PostingCsrView` (§2.4:
 *   a pair is selected by containment — the share of shared non-stop keys
 *   reaches `containmentThreshold`; the records of a key's posting block
 *   combine inside the block and stop keys are skipped). The selection takes
 *   the records of the changed files (`changedRecordIds`); on a cold run
 *   (empty set) it selects over every record the index holds.
 * - `usages` drops the pair when one record is a usage of the other (§5.1: neither
 *   is a usage of the other) — a composition, not a copy.
 * - `knownDuplicates` drops a pair the config declares a known duplicate.
 *
 * The same-import check (`filter/same-import.ts`) runs AFTER this stage, in the
 * matcher stage: the pair survives the filter stage, and a pair of two records
 * that hold `call`/`framework` edges to the same target is cut through the shared
 * `EdgeCSR` (§2.6 step 6 «After pair selection»): the pair itself is never
 * refused, its shared component's DOM and CSS leave the pair's two forms before
 * the matcher (`normalize/cut.ts`), and the usage wrapper stays for the framework
 * category.
 *
 * The surviving pairs are the input of the matcher stage; they are returned so the
 * caller can wire the next slice without re-running the selection.
 */
const runCuFilterStage = (stream: SagaStreamContext<CuConfig>): SelectedPair[] => {
	const pairs = pairsFromIndex(stream.postings, {
		recordIdsRestriction: stream.changedRecordIds,
		containmentThreshold: stream.config.containmentThreshold,
	});
	const surviving: SelectedPair[] = [];
	for (const pair of pairs) {
		// canonical-folder orientation (§2.4): app (a) and canon (b) fixed before
		// the filters; a pair with no canonical position is dropped here.
		const oriented = orientedPairOf(stream, pair);
		if (oriented === null) continue;
		// owner-part: one record nested inside the other → part and whole, not a duplicate (§6 item 11).
		if (!ownerPartFilter.test(stream.recordMeta, oriented.a, oriented.b).proceed) continue;
		// usages: the two records are one component used twice → the pair is refused.
		if (!usagesFilter.test(stream.recordMeta, oriented.a, oriented.b, stream.edges).proceed) {
			continue;
		}
		// known-duplicates: a config-declared pair (two different globs) is already
		// decided → refused.
		if (!knownDuplicatesFilter.test(stream.recordMeta, oriented.a, oriented.b, stream.config.knownDuplicates).proceed) {
			continue;
		}
		surviving.push(oriented);
	}
	return surviving;
};

export type { CuConfig, CuOptions };
