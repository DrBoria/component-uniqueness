// The same-import filter and the per-pair cut forms: a pair of records on two
// different files that `call`/`framework` to ONE interned target shares it —
// `test` answers `proceed: true` with the shared target, `cutPairForms` removes
// the expanded subtree of the shared usage and keeps the usage wrapper
// (§2.6 step 6, `normalize/cut.ts`).

import { describe, expect, it } from "vitest";

import { buildEdgeCsrView } from "@md-code/utils/csr";
import type { EdgeCsrView } from "@md-code/utils/csr";
import type { RecordMeta } from "@md-code/eslint-plugin/rule/types";
import type { CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";
import {
	CALL_CODE,
	FRAMEWORK_CODE,
	cutPairForms,
	sharedTargetsOf,
	test,
} from "@md-code/component-uniqueness/filter/same-import";

/** One edge of the forward walk: source file node → edge code → interned label. */
interface EdgeSpec {
	/** The source file node (0-based). */
	readonly from: number;
	/** The edge kind code (1..8). */
	readonly kind: number;
	/** The edge subkind code (0 when the source does not refine it). */
	readonly subkind: number;
	/** The interned label: the target symbol the codec emitted (§1.3). */
	readonly label: string;
	/** The target's file node (0 when the target is outside the repository). */
	readonly to: number;
}

/**
 * One `EdgeCsrView` built in memory from the edge list: the edges are ordered
 * per source node (the forward walk `edgesFrom` scans), every typed array is
 * filled in that order, and the reverse walk holds each node's incoming slots
 * (`buildEdgeCsrView` takes every typed array by hand — no index, no database).
 */
const viewOf = (fileCount: number, edges: readonly EdgeSpec[]): EdgeCsrView => {
	const sorted: EdgeSpec[] = [...edges].sort((left, right) => left.from - right.from);
	const edgeCount = sorted.length;
	const fwdOffsets = new Uint32Array(fileCount + 1);
	let forward = 0;
	for (let node = 0; node < fileCount; node += 1) {
		fwdOffsets[node] = forward;
		let own = 0;
		for (const edge of sorted) if (edge.from === node) own += 1;
		forward += own;
	}
	fwdOffsets[fileCount] = forward;

	const dstNodeIds = new Uint32Array(edgeCount);
	const edgeMeta = new Uint32Array(edgeCount);
	const labelIds = new Uint32Array(edgeCount);
	const revOffsets = new Uint32Array(fileCount + 1);
	const revSrcIds = new Uint32Array(edgeCount);
	const revEdgeIdx = new Uint32Array(edgeCount);
	const labelTable: string[] = [];
	const labelIndex = new Map<string, number>();
	const incoming: number[][] = Array.from({ length: fileCount }, () => []);

	let slot = 0;
	for (const edge of sorted) {
		dstNodeIds[slot] = edge.to;
		edgeMeta[slot] = (edge.subkind & 0xff) | ((edge.kind & 0xff) << 8);
		let label = labelIndex.get(edge.label);
		if (label === undefined) {
			label = labelTable.length;
			labelIndex.set(edge.label, label);
			labelTable.push(edge.label);
		}
		labelIds[slot] = label;
		incoming[edge.to]?.push(slot);
		slot += 1;
	}

	// The reverse walk: each node's incoming edge slots, in slot order.
	let reverse = 0;
	for (let node = 0; node < fileCount; node += 1) {
		revOffsets[node] = reverse;
		for (const target of incoming[node] ?? []) revSrcIds[reverse] = target;
		reverse += incoming[node]?.length ?? 0;
	}
	revOffsets[fileCount] = reverse;

	return buildEdgeCsrView({
		fwdOffsets,
		dstNodeIds,
		edgeMeta,
		labelIds,
		revOffsets,
		revSrcIds,
		revEdgeIdx,
		labelTable,
	});
};

/** The record meta the filter reads: one file node per record. */
const metaOf = (recordId: number, fileKey: string): RecordMeta => ({
	fileId: recordId,
	fileKey,
	parentRecordId: null,
	formHash: 1n,
	name: "Panel",
	lineStart: 1,
	lineEnd: 2,
});

/** The shared-target answer of two records over a view. */
const sharedOf = (a: number, b: number, view: EdgeCsrView): readonly string[] =>
	sharedTargetsOf((id) => metaOf(id, `f${id}.tsx`), a, b, view);

describe("same-import filter", () => {
	it("names a target both files call/framework to and never refuses the pair", () => {
		const view = viewOf(2, [
			{ from: 0, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "lib/shared.tsx#Badge", to: 0 },
			{ from: 1, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "lib/shared.tsx#Badge", to: 0 },
		]);
		const recordMeta = (id: number): RecordMeta | null => (id <= 1 ? metaOf(id, `f${id}.tsx`) : null);

		expect(test(recordMeta, 0, 1, view)).toEqual({
			proceed: true,
			sharedTargets: ["lib/shared.tsx#Badge"],
		});
	});

	it("answers an empty list for different targets, the same file and global targets", () => {
		const sameFile = viewOf(2, [
			{ from: 0, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "a/Panel.tsx#Badge", to: 0 },
			{ from: 1, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "a/Panel.tsx#Badge", to: 0 },
		]);
		expect(sharedOf(0, 2, sameFile)).toEqual([]);

		const different = viewOf(2, [
			{ from: 0, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "a/Panel.tsx#Badge", to: 0 },
			{ from: 1, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "b/Row.tsx#Icon", to: 0 },
		]);
		expect(sharedOf(0, 1, different)).toEqual([]);

		const globalTarget = viewOf(2, [
			{ from: 0, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "global#div", to: 0 },
			{ from: 1, kind: CALL_CODE, subkind: FRAMEWORK_CODE, label: "global#div", to: 0 },
		]);
		expect(sharedOf(0, 1, globalTarget)).toEqual([]);
	});

	it("reads only call/framework edges — an import edge to one file is not a shared call", () => {
		const view = viewOf(2, [
			{ from: 0, kind: 1, subkind: 0, label: "a/Panel.tsx#Badge", to: 1 },
			{ from: 1, kind: 1, subkind: 0, label: "b/Row.tsx#Badge", to: 0 },
		]);
		expect(sharedOf(0, 1, view)).toEqual([]);
	});
});

/** One cut form: a usage wrapper over a small expanded body. */
const formOf = (writtenName: string, bodyTags: readonly string[]): CuRecordForm => ({
	localKey: `${writtenName}.tsx`,
	name: writtenName,
	lineStart: 1,
	lineEnd: 4,
	lines: { start: 1, end: 4 },
	kindCode: 0,
	tags: [...bodyTags],
	nodes: [
		{ tag: writtenName, attributes: [], writtenTag: writtenName, component: writtenName, reference: true },
		...bodyTags.map((tag) => ({ tag, attributes: [] })),
	],
	markup: [
		{
			tag: writtenName,
			writtenTag: writtenName,
			attributes: [],
			line: 2,
			component: writtenName,
			reference: true,
			children: bodyTags.map((tag) => ({ tag, writtenTag: tag, attributes: [], line: 3, children: [] })),
		},
	],
	styleBlocks: [],
	styleDecls: [],
	dialect: "css",
});

describe("cutPairForms", () => {
	it("cuts the shared subtree and keeps the usage wrapper", () => {
		const shared = formOf("Badge", ["div", "span"]);
		const other = formOf("Icon", ["svg", "circle"]);

		const [cutA, cutB] = cutPairForms(shared, other, ["a/Row.tsx#Badge"]);

		// The usage wrapper stays; the expanded body leaves.
		expect(cutA.nodes.length).toBe(1);
		expect(cutA.nodes[0]).toMatchObject({ tag: "Badge", reference: true });
		expect(cutA.markup.length).toBe(1);
		expect(cutA.markup[0].children).toEqual([]);
		expect(cutA.tags).toEqual([]);
		// The other record's form is untouched — it shares nothing.
		expect(cutB.tags).toEqual([...other.tags]);
		expect(cutPairForms(other, other, ["Badge"])[0].tags).toEqual([...other.tags]);
	});

	it("leaves both forms alone when nothing is shared", () => {
		const shared = formOf("Badge", ["div"]);
		const other = formOf("Icon", ["svg"]);

		const [cutA, cutB] = cutPairForms(shared, other, []);

		expect(cutA).toBe(shared);
		expect(cutB).toBe(other);
	});
});
