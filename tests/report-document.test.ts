// The CU report document as a black box of the D-task: a small fixture run
// through `formatCuReport` with a stub stream, then the payload is held against
// the three rules of the brief — the page document carries no ready prose, the
// sentence of a finding lies at most twice, and every signal carries numbers.

import { describe, expect, it } from "vitest";
import fs from "node:fs";

import { encodeMatchBlob } from "@md-code/utils/match/blob";
import type { Observation } from "@md-code/utils/evidence/scoring";
import type { ReportDecision, ReportFinding, ReportPair } from "@md-code/sections/report";
import { CU_DEFAULT_CONFIG, CU_DEFAULT_POLICY } from "@md-code/component-uniqueness/config/schema";
import type { CuConfig } from "@md-code/component-uniqueness/config/schema";
import { formatCuReport } from "@md-code/component-uniqueness/report/format";
import type { CuCutForms } from "@md-code/component-uniqueness/report/format";
import type { CuFinding } from "@md-code/component-uniqueness/decision-maker/decide";
import type { CuMarkupNode, CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";

/** A stub record: one name, one file, one span. */
const metaOf = (recordId: number, name: string, fileKey: string, lineStart: number, lineEnd: number) => ({
	fileId: recordId,
	fileKey,
	parentRecordId: null,
	formHash: 1n,
	name,
	lineStart,
	lineEnd,
});

/** The observations a fixture pair carries: one category, all matching. */
const observationsOf = (rule: string): readonly Observation[] => [
	{ category: "structure", rule, state: "match", x: 1 },
];

const config = (): CuConfig => ({ ...CU_DEFAULT_POLICY, ...CU_DEFAULT_CONFIG });

/** A word label is a reference word (`tag`, `prop`) or the reference word
 * followed by a share ` · N%`. The word part is lowercase letters, spaces and
 * hyphens; the optional share is digits and a percent sign. */
const isWordCaption = (label: string): boolean => {
	const parts = label.split(" · ");
	if (parts.length === 0 || parts.length > 2) return false;
	const word = parts[0] ?? "";
	if (word.length === 0) return false;
	const first = word.charCodeAt(0);
	if (first < 97 || first > 122) return false;
	for (let index = 0; index < word.length; index += 1) {
		const code = word.charCodeAt(index);
		const isLower = code >= 97 && code <= 122;
		const isSpace = code === 32;
		const isDash = code === 45;
		if (!isLower && !isSpace && !isDash) return false;
	}
	if (parts.length === 2) {
		const share = parts[1] ?? "";
		if (share.length < 2 || share.charCodeAt(share.length - 1) !== 37) return false;
		for (let index = 0; index < share.length - 1; index += 1) {
			const code = share.charCodeAt(index);
			if (code < 48 || code > 57) return false;
		}
	}

	return true;
};

/** Run one duplicate finding through the CU report seam with a stub stream. */
const runDuplicate = () => {
	const appMeta = metaOf(1, "App", "src/app/Button", 10, 20);
	const canonMeta = metaOf(2, "Canon", "src/canon/Badge", 30, 40);
	const observations = observationsOf("dom_tag");
	const stream = {
		rootDir: "/repo",
		indexedFileCount: 2,
		recordCount: 2,
		recordMeta: (id: number) => (id === 1 ? appMeta : id === 2 ? canonMeta : null),
		config: config(),
		readBlob: () => null,
		readCachedMatches: () => encodeMatchBlob(observations),
	};
	const finding: CuFinding = {
		kind: "duplicate",
		recordA: 1,
		recordB: 2,
		score: 0.62,
		tier: 2,
		severity: "error",
		category: "structure",
		groupId: null,
		members: [],
		verdict: { duplicate: true, score: 0.62 },
		categories: { structure: 0.62 },
		metaBlob: new Uint8Array(0),
	};
	const fresh = new Map<string, Uint8Array>([["1:2", encodeMatchBlob(observations)]]);

	return formatCuReport(stream, [finding], fresh);
};

/** Run ONE group finding of three members through the CU report seam. */
const runGroup = () => {
	const metas = {
		1: metaOf(1, "Anchor", "src/app/Widget", 10, 20),
		2: metaOf(2, "One", "src/app/CopyOne", 30, 40),
		3: metaOf(3, "Two", "src/app/CopyTwo", 50, 60),
		4: metaOf(4, "Three", "src/app/CopyThree", 70, 80),
	};
	const observations = observationsOf("dom_tag");
	const stream = {
		rootDir: "/repo",
		indexedFileCount: 4,
		recordCount: 4,
		recordMeta: (id: number) => metas[id as keyof typeof metas] ?? null,
		config: config(),
		readBlob: () => null,
		readCachedMatches: () => encodeMatchBlob(observations),
	};
	const finding: CuFinding = {
		kind: "groupOfDuplicates",
		recordA: 1,
		recordB: null,
		score: 0.62,
		tier: 2,
		severity: "error",
		category: "structure",
		groupId: null,
		members: [2, 3, 4],
		verdict: { duplicate: true, score: 0.62 },
		categories: { structure: 0.62 },
		metaBlob: new Uint8Array(0),
	};
	const fresh = new Map<string, Uint8Array>([
		["1:2", encodeMatchBlob(observations)],
		["1:3", encodeMatchBlob(observations)],
		["1:4", encodeMatchBlob(observations)],
	]);

	return formatCuReport(stream, [finding], fresh);
};

/** The code name the snapshot board prints for a row (`<div> ← SharedShell`). */
const nodeOf = (codeName: string): CuMarkupNode => ({
	tag: "div",
	attributes: [],
	line: 10,
	children: [],
	codeName,
});

const formOf = (localKey: string, name: string): CuRecordForm => ({
	localKey,
	name,
	lineStart: 10,
	lineEnd: 20,
	lines: { start: 10, end: 20 },
	kindCode: 262,
	tags: [],
	nodes: [],
	markup: [],
	styleBlocks: [],
	styleDecls: [],
	dialect: null,
});

/** The snapshot rows the board prints of one side: one entry per markup node, in
 * tree order; `null` when the pair carries no snapshot of that side. */
const snapshotRowsOf = (pair: ReportPair | undefined, side: "left" | "right"): readonly string[] | null =>
	pair === undefined ? null : (pair.snapshots?.[side]?.html ?? []).map((row) => row.codeName ?? row.tag ?? "");
const runSharedRecord = () => {
	const metas = {
		1: metaOf(1, "Shared", "src/app/Shared", 10, 20),
		2: metaOf(2, "First", "src/app/First", 30, 40),
		3: metaOf(3, "Second", "src/app/Second", 50, 60),
	};
	const observations = observationsOf("dom_tag");
	// The three stored forms: record 1 holds BOTH usages, each partner its own.
	// Only the markup tree feeds the snapshot board; `nodes` and `tags` stay empty.
	const stored: Record<number, CuRecordForm> = {
		1: { ...formOf("loc-shared", "Shared"), markup: [nodeOf("Dialog"), nodeOf("Sheet")] },
		2: { ...formOf("loc-first", "First"), markup: [nodeOf("First")] },
		3: { ...formOf("loc-second", "Second"), markup: [nodeOf("Second")] },
	};
	const stream = {
		rootDir: "/repo",
		indexedFileCount: 3,
		recordCount: 3,
		recordMeta: (id: number) => metas[id as keyof typeof metas] ?? null,
		config: config(),
		readBlob: (id: number) => stored[id as keyof typeof stored] ?? null,
		readCachedMatches: () => encodeMatchBlob(observations),
	};
	const findings: CuFinding[] = [
		{
			kind: "duplicate",
			recordA: 1,
			recordB: 2,
			score: 0.62,
			tier: 2,
			severity: "error",
			category: "structure",
			groupId: null,
			members: [],
			verdict: { duplicate: true, score: 0.62 },
			categories: { structure: 0.62 },
			metaBlob: new Uint8Array(0),
		},
		{
			kind: "duplicate",
			recordA: 1,
			recordB: 3,
			score: 0.62,
			tier: 2,
			severity: "error",
			category: "structure",
			groupId: null,
			members: [],
			verdict: { duplicate: true, score: 0.62 },
			categories: { structure: 0.62 },
			metaBlob: new Uint8Array(0),
		},
	];
	const fresh = new Map<string, Uint8Array>([
		["1:2", encodeMatchBlob(observations)],
		["1:3", encodeMatchBlob(observations)],
	]);
	// The same-import filter cut each pair with its OWN shared target: pair (1, 2)
	// keeps record 1's `Sheet`, pair (1, 3) keeps record 1's `Dialog`.
	const cutForms = new Map<string, CuCutForms>([
		[
			"1:2",
			{
				recordA: 1,
				formA: { ...stored[1], markup: [nodeOf("Sheet")] },
				recordB: 2,
				formB: { ...stored[2], markup: [nodeOf("First")] },
			},
		],
		[
			"1:3",
			{
				recordA: 1,
				formA: { ...stored[1], markup: [nodeOf("Dialog")] },
				recordB: 3,
				formB: { ...stored[3], markup: [nodeOf("Second")] },
			},
		],
	]);

	return formatCuReport(stream, findings, fresh, cutForms);
};

describe("component-uniqueness report document (D)", () => {
	it("draws each pair's OWN cut, not a neighbour pair's form", () => {
		const { htmlPayload } = runSharedRecord();
		const pairOf = (otherPath: string): ReportPair | undefined =>
			htmlPayload.pairs.find(
				(pair) =>
					(pair.left?.path === "src/app/Shared" && pair.right?.path === otherPath) ||
					(pair.left?.path === otherPath && pair.right?.path === "src/app/Shared"),
			);

		const firstPair = pairOf("src/app/First");
		const secondPair = pairOf("src/app/Second");
		expect(firstPair, "pair (1, 2) is in the document").toBeDefined();
		expect(secondPair, "pair (1, 3) is in the document").toBeDefined();
		if (firstPair === undefined || secondPair === undefined) return;

		// The shared side (record 1) is the ONE side the cut travels through: each
		// pair's left snapshot must show that pair's OWN cut.
		const firstRows = snapshotRowsOf(firstPair, "left");
		const secondRows = snapshotRowsOf(secondPair, "left");
		expect(firstRows, "pair (1, 2) carries a snapshot").not.toBeNull();
		expect(secondRows, "pair (1, 3) carries a snapshot").not.toBeNull();
		if (firstRows === null || secondRows === null) return;

		// Pair (1, 2) was cut to record 1's `Sheet`: its own snapshot shows `Sheet`
		// and NOT `Dialog` — the neighbour pair's cut (`Dialog`) never reaches it.
		expect(firstRows).toContain("Sheet");
		expect(firstRows).not.toContain("Dialog");
		// Pair (1, 3) was cut to record 1's `Dialog`: its own snapshot shows `Dialog`
		// and NOT `Sheet` — the other way round.
		expect(secondRows).toContain("Dialog");
		expect(secondRows).not.toContain("Sheet");
	});

	it("holds no ready prose in the pair and the finding", () => {
		const { htmlPayload } = runDuplicate();
		const pair = htmlPayload.pairs[0] as ReportPair | undefined;
		const finding = htmlPayload.findings[0] as ReportFinding | undefined;

		expect(pair, "the run carries one pair").toBeDefined();
		expect(finding, "the run carries one finding").toBeDefined();
		if (pair === undefined || finding === undefined) return;

		const cliText = pair.cli ?? "";
		expect(cliText).not.toContain("places  ");
		expect(cliText).not.toContain("n/k ");
		expect(finding.message ?? "").not.toContain("places  ");
		expect(finding.message ?? "").not.toContain("n/k ");
	});

	it("holds the sentence of the finding at most twice", () => {
		const { htmlPayload } = runDuplicate();
		const finding = htmlPayload.findings[0] as ReportFinding | undefined;
		if (finding === undefined) return;

		const sentence = finding.message ?? "";
		expect(sentence, "the finding states a sentence").not.toBe("");
		const text = JSON.stringify(finding);
		let count = 0;
		let from = text.indexOf(sentence);
		while (from !== -1) {
			count += 1;
			from = text.indexOf(sentence, from + sentence.length);
		}
		expect(count, "the sentence lies at most twice").toBeLessThanOrEqual(2);
	});

	it("gives every signal numeric score, n, weight and contribution", () => {
		const { htmlPayload } = runDuplicate();
		const finding = htmlPayload.findings[0] as ReportFinding | undefined;
		const decision = finding?.decision as ReportDecision | undefined;

		expect(decision, "the finding carries a decision").toBeDefined();
		if (decision === undefined) return;
		expect(decision.signals?.length ?? 0).toBeGreaterThan(0);
		for (const signal of decision.signals ?? []) {
			expect(typeof signal.score).toBe("number");
			expect(typeof signal.n).toBe("number");
			expect(typeof signal.weight).toBe("number");
			expect(typeof signal.contribution).toBe("number");
			expect(Number.isFinite(signal.score)).toBe(true);
			expect(Number.isFinite(signal.n)).toBe(true);
			expect(Number.isFinite(signal.weight)).toBe(true);
			expect(Number.isFinite(signal.contribution)).toBe(true);
		}
	});

	it("turns a group of three members into ONE finding row", () => {
		const { htmlPayload } = runGroup();
		const groupRows = htmlPayload.findings.filter((finding) => finding.kind === "groupOfDuplicates");
		const memberPairs = htmlPayload.pairs.filter((pair) => pair.memberOf !== undefined);

		expect(groupRows, "one group row, not one row per member").toHaveLength(1);
		expect(htmlPayload.findings.length, "the rows are the findings of the stats").toBe(htmlPayload.stats.findings);
		const groupRow = groupRows[0];
		expect(groupRow, "the group row carries the group id").toBeDefined();
		if (groupRow === undefined) return;
		expect(String(groupRow.id)).toMatch(/^groupOfDuplicates:/);
		expect(groupRow.message ?? "", "the group row carries the group message").toContain("Group of duplicates");

		expect(memberPairs, "one pair per member, each naming the group").toHaveLength(3);
		for (const pair of memberPairs) {
			expect(pair.memberOf, "every member pair names the group").toBe(groupRow.groupId);
			const cli = pair.cli ?? "";
			expect(cli.length, "the member pair states its own short sentence").toBeLessThan(400);
			expect(cli).not.toContain("Group of duplicates");
			expect(cli).not.toContain("\n  ");
		}

		const message = groupRow.message ?? "";
		let count = 0;
		let from = JSON.stringify(htmlPayload.findings).indexOf(message);
		while (from !== -1) {
			count += 1;
			from = JSON.stringify(htmlPayload.findings).indexOf(message, from + message.length);
		}
		expect(count, "the group message lies at most twice in the rows").toBeLessThanOrEqual(2);
	});

	it("labels a comparison with what it compared, both values and the state", () => {
		fs.mkdirSync(".scratch/caption-fixture", { recursive: true });
		const leftFile = ".scratch/caption-fixture/a.tsx";
		const rightFile = ".scratch/caption-fixture/b.tsx";
		fs.writeFileSync(leftFile, "export const Card = () => <div className=\"card\"></div>;\n");
		fs.writeFileSync(rightFile, "export const Tile = () => <span className=\"card\"></span>;\n");

		try {
			const appMeta = metaOf(1, "Card", leftFile, 1, 1);
			const canonMeta = metaOf(2, "Tile", rightFile, 1, 1);
			const observations: readonly Observation[] = [
				{
					category: "structure",
					rule: "tag:div",
					state: "mismatch",
					x: 0.5,
					correlationKey: "tag:div~span",
					a: { line: 0, column: 28, columnEnd: 31 },
					b: { line: 0, column: 28, columnEnd: 33 },
				},
				{
					category: "styles",
					rule: "padding",
					state: "match",
					x: 1,
					correlationKey: "prop:padding#0",
					a: { line: 0, column: 0, columnEnd: 7 },
					b: { line: 0, column: 0, columnEnd: 7 },
				},
			];
			const nodeTag = (tag: string): CuMarkupNode => ({
				tag,
				attributes: [],
				line: 1,
				children: [],
				codeName: null,
			});
			const declOf = (tag: string): CuRecordForm["styleDecls"][number] => ({
				elementPath: tag,
				prop: "padding",
				rawText: "14px",
				kind: "dimension",
				canonicalNumeric: 14,
				canonicalUnit: "px",
				canonicalHex: null,
				isThemeExpr: false,
				sourceDialect: "css",
				origin: { line: 1 },
			});
			const formOf: (id: number) => CuRecordForm = (id) => ({
				localKey: `loc-${id}`,
				name: id === 1 ? "Card" : "Tile",
				lineStart: 1,
				lineEnd: 1,
				lines: { start: 1, end: 1 },
				kindCode: 262,
				tags: [id === 1 ? "div" : "span"],
				nodes: [],
				markup: [nodeTag(id === 1 ? "div" : "span")],
				styleBlocks: [],
				styleDecls: [declOf(id === 1 ? "div" : "span")],
				dialect: null,
			});
			const stream = {
				rootDir: process.cwd(),
				indexedFileCount: 2,
				recordCount: 2,
				recordMeta: (id: number) => (id === 1 ? appMeta : id === 2 ? canonMeta : null),
				config: config(),
				readBlob: (id: number) => formOf(id),
				readCachedMatches: () => encodeMatchBlob(observations),
			};
			const finding: CuFinding = {
				kind: "duplicate",
				recordA: 1,
				recordB: 2,
				score: 0.62,
				tier: 2,
				severity: "error",
				category: "structure",
				groupId: null,
				members: [],
				verdict: { duplicate: true, score: 0.62 },
				categories: { structure: 0.62 },
				metaBlob: new Uint8Array(0),
			};
			const fresh = new Map<string, Uint8Array>([["1:2", encodeMatchBlob(observations)]]);
			const { htmlPayload } = formatCuReport(stream, [finding], fresh);
			const pair = htmlPayload.pairs[0] as ReportPair | undefined;
			const labels = Object.values(pair?.links ?? {}).flat().map((link) => link.label ?? "");

			// The tag ribbon is NOT identical (div vs span, 0.5) so it keeps its
			// share: `tag · 50%`. The styles link is one WORD of WHAT was
			// compared (`prop`), and being identical carries no number.
			expect(labels, "the pair carries the tag and the padding link").toEqual([
				"tag · 50%",
				"prop",
			]);
			for (const label of labels) {
				expect(label, "no label carries an arrow").not.toContain("↔");
				expect(label, "no label prints a state word").not.toBe("same");
				expect(label, "no label prints a state word").not.toBe("differs");
				expect(isWordCaption(label), "is a word (or a word with a share)").toBe(true);
			}
		} finally {
			fs.rmSync(".scratch/caption-fixture", { recursive: true, force: true });
		}
	});
});
