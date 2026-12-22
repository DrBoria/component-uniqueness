"use strict";

// packages/component-uniqueness/filter/same-import.ts — THE SAME-IMPORT FILTER
// (§2.6 step 6 «After pair selection», the filter table's `same-import` row).
//
// The filter's question on one pair: do the two records' pieces hold the SAME
// `call` relation with subkind `framework` to ONE and the same target symbol —
// the interned label of the edge (`edges.labelTable[edge.labelId]`, e.g.
// `webview-ui/src/components/chat/WarningRow.tsx#WarningRow`)? Two components
// that render one imported component share its DOM and its CSS: the pair is NOT
// refused — only those categories are cut through the per-pair cut forms
// (`cutSharedSubtree` of `../../normalize/cut`), and the usage itself stays
// untouched for the framework category.
//
// The relation vocabulary is the language's, one for every product (§4.3): the
// filter names the relations it reads once, through the core's `relationCodeOfName`
// and `subkindCodeOf`. The edges are walked with the shared walk (`edgesFrom`,
// `@md-code/utils/csr/edge-walk`); a `global#…` target is the markup language
// itself and is never shared (§1.3).

import type { EdgeCsrView } from "@md-code/utils/csr";
import { edgesFrom } from "@md-code/utils/csr/edge-walk";
import type { RecordMetaLookup } from "@md-code/eslint-plugin/rule/types";
import { relationCodeOfName, subkindCodeOf } from "@md-code/eslint-plugin/rule/relation-codes";
import type { CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";
import { cutSharedSubtree } from "@md-code/component-uniqueness/normalize/cut";

const FRAMEWORK_SUBKIND = "framework";

/** The relation code of `call` (§4.3). */
export const CALL_CODE = relationCodeOfName("call");

/** The subkind code of `call`/`framework` (§4.3). */
export const FRAMEWORK_CODE = subkindCodeOf("call", FRAMEWORK_SUBKIND);

/** The verdict of the same-import check on one pair. */
export interface SameImportVerdict {
	/** `true` when the pair is not refused — a shared import cuts categories, never the pair. */
	readonly proceed: boolean;
	/** The target symbols both records `call`/`framework` to (empty when none is shared). */
	readonly sharedTargets: readonly string[];
}

/**
 * The targets two records share: `call`/`framework` edges of one record's file
 * whose interned label the other record's file also holds. Shared by both the
 * cut (one set of names for every place that reads the pair) and the test below.
 */
export const sharedTargetsOf = (
	recordMeta: RecordMetaLookup,
	recordA: number,
	recordB: number,
	edges: EdgeCsrView,
): readonly string[] => {
	const metaA = recordMeta(recordA);
	const metaB = recordMeta(recordB);
	if (metaA === null || metaB === null || metaA.fileId === metaB.fileId) return [];
	const ofA = new Set<string>();
	for (const edge of edgesFrom(edges, metaA.fileId)) {
		// A native tag (`global#…`) is the markup language, not an imported component.
		if (edge.edgeKind !== CALL_CODE || edge.subkind !== FRAMEWORK_CODE || edge.target.startsWith("global#")) continue;
		if (!ofA.has(edge.target)) ofA.add(edge.target);
	}
	const shared = new Set<string>();
	for (const edge of edgesFrom(edges, metaB.fileId)) {
		if (edge.edgeKind !== CALL_CODE || edge.subkind !== FRAMEWORK_CODE) continue;
		if (edge.target.startsWith("global#")) continue;
		if (ofA.has(edge.target)) shared.add(edge.target);
	}

	return [...shared];
};

/**
 * The verdict of the same-import check on one pair. The pair itself always
 * proceeds: a shared import is a composition, not a copy — only the categories
 * that would read the shared component's DOM and CSS are cut for THIS pair (the
 * per-pair cut forms, `cutPairForms`), and the usage wrapper stays for the
 * framework category.
 */
export const test = (
	recordMeta: RecordMetaLookup,
	recordA: number,
	recordB: number,
	edges: EdgeCsrView,
): SameImportVerdict => {
	const sharedTargets = sharedTargetsOf(recordMeta, recordA, recordB, edges);

	return { proceed: true, sharedTargets };
};

/**
 * The two CUT forms of one pair: each record's form loses the expanded subtree of
 * every usage that holds one of the pair's shared targets. The identity of a usage
 * is the target §1.3 names — the `#` symbol half of the interned label (`<file key>#<tag>`
 * → `<tag>`, `node_modules/<pkg>/<sub>[#<tag>]` → `<tag>`) — and `writtenTag` on the
 * markup node carries that same written tag, so the cut matches them by name.
 * `global#…` targets are the markup language itself and never cut (§1.3).
 */
export const cutPairForms = (
	formA: CuRecordForm,
	formB: CuRecordForm,
	sharedTargets: readonly string[],
): readonly [CuRecordForm, CuRecordForm] => {
	const names: string[] = [];
	for (const target of sharedTargets) {
		const hashAt = target.lastIndexOf("#");
		if (hashAt !== -1) names.push(target.slice(hashAt + 1));
	}
	if (names.length === 0) return [formA, formB];

	return [cutSharedSubtree(formA, names), cutSharedSubtree(formB, names)];
};
