"use strict";

// packages/component-uniqueness/filter/usages.ts — THE USAGES FILTER (§4.3, §5).
//
// The relation vocabulary is the language's, one for every product (§4.3): the
// filter names the relations it reads once, through the core's `relationCodeOfName`,
// and decodes a found edge with the core's `relationKindOf` — there is no local
// list of edge names and no second reverse mapping.
//
// The filter's question (§5, the filter table): neither record renders the other.
// A component that RENDERS the other one is a composition, not a copy — the pair is
// refused before scoring. The evidence is a `call` edge (subkind `framework` for a
// JSX tag, plain `call` for a function call) from one record's file to the other's.

import type { EdgeCsrView } from "@md-code/utils/csr";
import { edgesFrom } from "@md-code/utils/csr/edge-walk";
import type { RecordMetaLookup } from "@md-code/eslint-plugin/rule/types";
import { relationCodeOfName } from "@md-code/eslint-plugin/rule/relation-codes";

/** The verdict of the usage check on one pair. */
export interface UsagesVerdict {
	/** `true` when neither record calls the other; the pair proceeds to scoring. */
	readonly proceed: boolean;
	/** The record ids that call the other: `recordA` when A calls B, `recordB` when B calls A. */
	readonly callers: readonly number[];
}

/** The relation code of `call` (§4.3). */
export const CALL_CODE = relationCodeOfName("call");

/**
 * Is one of the two records used by the other?
 *
 * Reads the shared `edges` view: a `call` edge from the file of one record to the
 * file of the other means the first renders the second — a composition, not a
 * duplicate. Records of the same file are never usages of one another (a file does
 * not import itself).
 */
export const test = (
	recordMeta: RecordMetaLookup,
	recordA: number,
	recordB: number,
	edges: EdgeCsrView,
): UsagesVerdict => {
	const metaA = recordMeta(recordA);
	const metaB = recordMeta(recordB);
	if (metaA === null || metaB === null) {
		return { proceed: true, callers: [] };
	}
	if (metaA.fileId === metaB.fileId) {
		return { proceed: true, callers: [] };
	}
	const callers: number[] = [];
	if (callsFile(edges, metaA.fileId, metaB.fileId)) callers.push(recordA);
	if (callsFile(edges, metaB.fileId, metaA.fileId)) callers.push(recordB);
	if (callers.length === 0) {
		return { proceed: true, callers: [] };
	}
	return { proceed: false, callers };
};

/** Does the file `srcFileId` carry a `call` edge to `dstFileId`? */
const callsFile = (edges: EdgeCsrView, srcFileId: number, dstFileId: number): boolean =>
	edgesFrom(edges, srcFileId).some((edge) => edge.edgeKind === CALL_CODE && edge.dstNodeId === dstFileId);