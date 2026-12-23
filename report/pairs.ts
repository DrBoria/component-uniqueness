"use strict";

// packages/component-uniqueness/report/pairs.ts — the pair payload of the CU
// report: the semantic links and the per-category analysis built from the
// matcher observations and the two record forms.
//
// Every place comes from its observation (`a` / `b`); this module never
// searches the source text. One observation is one link.

import type { Observation, Place } from "@md-code/utils/evidence/scoring";
import type { CategoryScore } from "@md-code/utils/evidence/scoring";
import type { CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";
import type { ReportPair } from "@md-code/sections/report";
import { linkToneOf } from "@md-code/sections/report/tone";
import type { LinkTone } from "@md-code/sections/report/tone";
import { laneCaption } from "@md-code/sections/report/words";
import { CU_CATEGORIES } from "@md-code/component-uniqueness/config/schema";

type PairLinks = NonNullable<ReportPair["links"]>;
type PairLink = PairLinks[string][number];
type LinkEnd = NonNullable<PairLink["left"]>;
type PairAnalysis = NonNullable<ReportPair["analysis"]>;

/** One side of a pair as the report reads it: the first line and the lines themselves. */
export interface SideSpan {
	readonly startLine: number;
	readonly lines: readonly string[];
}

interface CuDecl {
	readonly prop: string;
	readonly rawText: string;
	readonly elementPath: string;
	/** The Tailwind class token that wrote the declaration, when the codec has one. */
	readonly sourceToken: string | null;
	/** The absolute line the codec reported for the declaration (1-based). */
	readonly line: number;
}

/** One analysis row of one category. */
export interface CuAnalysisRow {
	readonly name: string;
	readonly left: CuAnalysisSide | null;
	readonly right: CuAnalysisSide | null;
	readonly shared: boolean;
	readonly same: boolean;
	readonly [key: string]: unknown;
}

/** One side of an analysis row: the construct name, where it sits and its details. */
export interface CuAnalysisSide {
	readonly name: string;
	readonly line?: number | null;
	readonly [key: string]: unknown;
}

/** The category analysis shape the CU document carries. */
export interface CuCategoryAnalysis {
	readonly rows: readonly CuAnalysisRow[];
	readonly sharedCount: number;
	readonly agreedCount: number;
	readonly leftCount: number;
	readonly rightCount: number;
	readonly score: number;
	readonly hasEvidence: boolean;
	readonly evidence: Readonly<Record<string, unknown>>;
	readonly [key: string]: unknown;
}

export type CuAnalysisDocument = PairAnalysis & {
	readonly structure: CuCategoryAnalysis;
	readonly styles: CuCategoryAnalysis;
	readonly framework: CuCategoryAnalysis;
	readonly a11y: CuCategoryAnalysis;
	readonly behavior: CuCategoryAnalysis;
	readonly [key: string]: unknown;
};

/** What the CU pair builder needs from one pair. */
export interface CuPairDetailsInput {
	readonly left: SideSpan;
	readonly right: SideSpan;
	readonly leftForm: CuRecordForm | null;
	readonly rightForm: CuRecordForm | null;
	readonly observations: readonly Observation[];
	readonly categories: readonly CategoryScore[];
}

/** What the pair builder answers for one pair. */
export interface CuPairDetails {
	readonly links: PairLinks;
	readonly analysis: CuAnalysisDocument;
	readonly members: Readonly<Record<string, readonly string[]>>;
}

/** One end from an observation place: report lines are 1-based, columns 0-based.
 *  The span is the one the matcher recorded — never a word looked up in the
 *  line. A span that crosses lines paints from its column to the line's end. */
const placeEndOf = (name: string, key: string, place: Place | undefined): LinkEnd | null => {
	if (place === undefined) return null;
	const multiLine = place.lineEnd !== undefined && place.lineEnd !== place.line;

	return {
		name,
		key,
		line: place.line + 1,
		...(place.column === undefined ? {} : { from: place.column }),
		...(place.columnEnd === undefined ? {} : { to: multiLine ? Number.MAX_SAFE_INTEGER : place.columnEnd }),
	};
};

/** The place of one analysis side from an observation place: the same 1-based
 *  line and 0-based span as a link end, with `line: null` when no place exists. */
const analysisPlaceOf = (place: Place | undefined): { line: number | null; from?: number; to?: number } => {
	if (place === undefined) return { line: null };
	const multiLine = place.lineEnd !== undefined && place.lineEnd !== place.line;

	return {
		line: place.line + 1,
		...(place.column === undefined ? {} : { from: place.column }),
		...(place.columnEnd === undefined ? {} : { to: multiLine ? Number.MAX_SAFE_INTEGER : place.columnEnd }),
	};
};

/** The names an observation compared, read from `correlationKey` (§5.0): a `~`
 *  pair splits; one name fills both sides when both places exist, the one side
 *  that carries the element otherwise. Empty when the observation names nothing. */
export const observationNamesOf = (
	observation: Observation,
): { readonly leftName: string; readonly rightName: string; readonly x?: number } => {
	const key = observation.correlationKey ?? "";
	if (key === "") return { leftName: "", rightName: "" };
	const x = observation.x === undefined ? {} : { x: observation.x };
	const cut = key.indexOf("~");
	if (cut >= 0) {
		return { leftName: key.slice(0, cut), rightName: key.slice(cut + 1), ...x };
	}
	const hasA = observation.a !== undefined;
	const hasB = observation.b !== undefined;

	return {
		leftName: hasA || !hasB ? key : "",
		rightName: hasB || !hasA ? key : "",
		...x,
	};
};

interface ObservationNames {
	readonly leftName: string;
	readonly rightName: string;
	readonly x?: number;
}

const linkOf = (
	connectionId: string,
	label: string,
	tone: LinkTone,
	left: LinkEnd | null,
	right: LinkEnd | null,
	names: ObservationNames,
): PairLink => ({
	connectionId,
	label,
	tone,
	leftColumn: "0",
	rightColumn: "1",
	left,
	right,
	leftName: names.leftName,
	rightName: names.rightName,
	...(names.x === undefined ? {} : { x: names.x }),
});

const unique = (values: readonly string[]): string[] => [...new Set(values)];

/**
 * Does the engine count this observation in `n`? Everything except
 * `notApplicable` — an `unavailable` attempt is still one compared fact.
 */
const isCounted = (observation: Observation): boolean => observation.state !== "notApplicable";

const attributeOf = (form: CuRecordForm | null, name: string): boolean =>
	(form?.nodes ?? []).some((node) => node.attributes.some((attr) => attr.name === name));

const headingCountOf = (form: CuRecordForm | null): number =>
	(form?.nodes ?? []).filter((node) => /^h[1-6]$/.test(node.tag.toLowerCase())).length;

const buttonTypeCountOf = (form: CuRecordForm | null): number =>
	(form?.nodes ?? []).filter(
		(node) => node.tag.toLowerCase() === "button" && node.attributes.some((attr) => attr.name === "type" && attr.value !== null),
	).length;

const tagCountOf = (form: CuRecordForm | null, tag: string): number =>
	(form?.nodes ?? []).filter((node) => node.tag.toLowerCase() === tag.toLowerCase()).length;

const componentTagsOf = (form: CuRecordForm | null): readonly string[] => {
	const out: string[] = [];
	for (const node of form?.nodes ?? []) {
		if (/^[A-Z]/.test(node.tag)) out.push(node.tag);
	}

	return out;
};

const declsByProp = (form: CuRecordForm | null): ReadonlyMap<string, readonly CuDecl[]> => {
	const map = new Map<string, CuDecl[]>();
	for (const decl of form?.styleDecls ?? []) {
		const list = map.get(decl.prop) ?? [];
		list.push({
			prop: decl.prop,
			rawText: decl.rawText,
			elementPath: decl.elementPath,
			sourceToken: decl.sourceToken ?? null,
			line: decl.origin.line,
		});
		map.set(decl.prop, list);
	}

	return map;
};

const takeDecl = (
	lists: ReadonlyMap<string, readonly CuDecl[]>,
	cursors: Map<string, number>,
	prop: string,
): CuDecl | null => {
	const list = lists.get(prop) ?? [];
	const index = cursors.get(prop) ?? 0;
	cursors.set(prop, index + 1);

	return list[index] ?? null;
};

/** Build the links, the analysis and the category member names of one CU pair. */
const buildCuPairDetails = (input: CuPairDetailsInput): CuPairDetails => {
	const { leftForm, rightForm, observations } = input;
	const links: Record<string, PairLink[]> = Object.fromEntries(CU_CATEGORIES.map((id) => [id, [] as PairLink[]]));
	const members: Record<string, string[]> = Object.fromEntries(CU_CATEGORIES.map((id) => [id, [] as string[]]));
	const rowsByCategory: Record<string, CuAnalysisRow[]> = Object.fromEntries(
		CU_CATEGORIES.map((id) => [id, [] as CuAnalysisRow[]]),
	);
	const linkCounts = new Map<string, number>();
	const pushLink = (category: string, id: string, link: PairLink): void => {
		const count = (linkCounts.get(id) ?? 0) + 1;
		linkCounts.set(id, count);
		const uniqueId = count === 1 ? id : `${id}#${String(count)}`;
		const bucket = links[category];
		if (bucket !== undefined) bucket.push({ ...link, connectionId: uniqueId });
	};

	const leftDeclLists = declsByProp(leftForm);
	const rightDeclLists = declsByProp(rightForm);
	const leftDeclCursor = new Map<string, number>();
	const rightDeclCursor = new Map<string, number>();

	for (const observation of observations) {
		const category = observation.category;

		if (category === "structure") {
			const names = observationNamesOf(observation);
			if (observation.rule === "dom_tree_align") {
				const leftEnd = placeEndOf("tree", "align", observation.a);
				const rightEnd = placeEndOf("tree", "align", observation.b);
				if (leftEnd !== null || rightEnd !== null) {
					pushLink(
						"structure",
						"same:structure:align",
						linkOf(
							"same:structure:align",
							laneCaption(
								"tree",
								"",
								"",
								observation.state === "match" ? "same" : leftEnd === null || rightEnd === null ? "oneSided" : "differs",
								observation.x !== undefined && observation.x < 1 ? observation.x : undefined,
							),
							linkToneOf(observation.state),
							leftEnd,
							rightEnd,
							names,
						),
					);
				}
				rowsByCategory["structure"]?.push({
					name: "tree alignment",
					left: { name: "tree", ...analysisPlaceOf(observation.a) },
					right: { name: "tree", ...analysisPlaceOf(observation.b) },
					shared: true,
					same: observation.state === "match",
				});
				continue;
			}
			if (!isCounted(observation)) continue;
			if (names.leftName === "" && names.rightName === "") continue;
			const leftTag = names.leftName === "" ? null : names.leftName;
			const rightTag = names.rightName === "" ? null : names.rightName;
			const leftEnd = leftTag === null ? null : placeEndOf(leftTag, `tag:${leftTag}`, observation.a);
			const rightEnd = rightTag === null ? null : placeEndOf(rightTag, `tag:${rightTag}`, observation.b);
			const name = leftTag !== null && rightTag !== null && leftTag !== rightTag ? `${leftTag}~${rightTag}` : (leftTag ?? rightTag ?? "");
			if (leftEnd !== null || rightEnd !== null) {
				pushLink(
					"structure",
					`same:structure:${name}`,
					linkOf(
						`same:structure:${name}`,
						laneCaption(
							"tag",
							leftTag ?? "",
							rightTag ?? "",
							observation.state === "match" ? "same" : leftTag === null || rightTag === null ? "oneSided" : "differs",
							observation.x !== undefined && observation.x < 1 ? observation.x : undefined,
						),
						linkToneOf(observation.state),
						leftEnd,
						rightEnd,
						names,
					),
				);
			}
			rowsByCategory["structure"]?.push({
				name,
				left: leftTag === null ? null : { name: leftTag, ...analysisPlaceOf(observation.a) },
				right: rightTag === null ? null : { name: rightTag, ...analysisPlaceOf(observation.b) },
				shared: leftTag !== null && rightTag !== null,
				same: observation.state === "match",
			});
			if (observation.state === "match" && rightTag !== null) members["structure"]?.push(rightTag);
			continue;
		}

		if (category === "styles") {
			if (!isCounted(observation)) continue;
			const names = observationNamesOf(observation);
			const prop = names.leftName !== "" ? names.leftName : names.rightName;
			if (prop === "") continue;
			const leftDecl = takeDecl(leftDeclLists, leftDeclCursor, prop);
			const rightDecl = takeDecl(rightDeclLists, rightDeclCursor, prop);
			const endKey = `${prop}:${observation.a?.line ?? ""}:${observation.b?.line ?? ""}`;
			const leftEnd = placeEndOf(prop, endKey, observation.a);
			const rightEnd = placeEndOf(prop, endKey, observation.b);
			if (leftEnd !== null || rightEnd !== null) {
				pushLink(
					"styles",
					`same:styles:${prop}`,
					linkOf(
						`same:styles:${prop}`,
						laneCaption(
							"prop",
							leftDecl?.rawText ?? "",
							rightDecl?.rawText ?? "",
							observation.state === "match" ? "same" : leftDecl === null || rightDecl === null ? "oneSided" : "differs",
							observation.x !== undefined && observation.x < 1 ? observation.x : undefined,
						),
						linkToneOf(observation.state),
						leftEnd,
						rightEnd,
						names,
					),
				);
			}
			rowsByCategory["styles"]?.push({
				name: prop,
				tag: leftDecl?.elementPath ?? rightDecl?.elementPath ?? "",
				left: leftDecl === null ? null : { name: prop, value: leftDecl.rawText, ...analysisPlaceOf(observation.a) },
				right: rightDecl === null ? null : { name: prop, value: rightDecl.rawText, ...analysisPlaceOf(observation.b) },
				shared: leftDecl !== null && rightDecl !== null,
				same: observation.state === "match",
			});
			if (observation.state === "match") members["styles"]?.push(prop);
			continue;
		}

		if (category === "framework") {
			if (observation.rule === "component_ref") {
				const names = observationNamesOf(observation);
				if (names.leftName === "" && names.rightName === "") continue;
				const leftTag = names.leftName === "" ? null : names.leftName;
				const rightTag = names.rightName === "" ? null : names.rightName;
				const leftEnd = leftTag === null ? null : placeEndOf(leftTag, `comp:${leftTag}`, observation.a);
				const rightEnd = rightTag === null ? null : placeEndOf(rightTag, `comp:${rightTag}`, observation.b);
				const name = leftTag ?? rightTag ?? "";
				if (leftEnd !== null || rightEnd !== null) {
					pushLink(
						"framework",
						`same:framework:comp:${name}`,
						linkOf(
							`same:framework:comp:${name}`,
							laneCaption(
								"component",
								leftTag ?? "",
								rightTag ?? "",
								observation.state === "match" ? "same" : leftTag === null || rightTag === null ? "oneSided" : "differs",
							),
							linkToneOf(observation.state),
							leftEnd,
							rightEnd,
							names,
						),
					);
				}
				rowsByCategory["framework"]?.push({
					name,
					kind: "component",
					left: leftTag === null ? null : { name: leftTag, ...analysisPlaceOf(observation.a) },
					right: rightTag === null ? null : { name: rightTag, ...analysisPlaceOf(observation.b) },
					shared: leftTag !== null && rightTag !== null,
					same: observation.state === "match",
				});
				if (observation.state === "match") members["framework"]?.push(name);
				continue;
			}
			if (observation.rule === "component_props") {
				if (!isCounted(observation)) continue;
				const names = observationNamesOf(observation);
				const prop = names.leftName !== "" ? names.leftName : names.rightName;
				if (prop === "") continue;
				const endKey = `${prop}:${observation.a?.line ?? ""}:${observation.b?.line ?? ""}`;
				const leftEnd = placeEndOf(prop, endKey, observation.a);
				const rightEnd = placeEndOf(prop, endKey, observation.b);
				const name = prop;
				if (leftEnd !== null || rightEnd !== null) {
					pushLink(
						"framework",
						`same:framework:prop:${prop}`,
						linkOf(
							`same:framework:prop:${prop}`,
							laneCaption(
								"prop",
								prop,
								prop,
								observation.state === "match" ? "same" : "differs",
								observation.x !== undefined && observation.x < 1 ? observation.x : undefined,
							),
							linkToneOf(observation.state),
							leftEnd,
							rightEnd,
							names,
						),
					);
				}
				rowsByCategory["framework"]?.push({
					name,
					kind: "prop",
					prop,
					left: { name: prop, ...analysisPlaceOf(observation.a) },
					right: { name: prop, ...analysisPlaceOf(observation.b) },
					shared: true,
					same: observation.state === "match",
				});
				if (observation.state === "match") members["framework"]?.push(name);
			}
			continue;
		}

		if (category === "a11y") {
			if (!isCounted(observation)) continue;
			const names = observationNamesOf(observation);
			const key = observation.correlationKey ?? "";
			let name = "";
			let word = "a11y";
			let leftHas = false;
			let rightHas = false;
			if (observation.rule === "landmark_heading") {
				name = "heading";
				word = "heading";
				leftHas = headingCountOf(leftForm) > 0;
				rightHas = headingCountOf(rightForm) > 0;
			} else if (observation.rule === "button_type") {
				name = "button:type";
				word = "button type";
				leftHas = buttonTypeCountOf(leftForm) > 0;
				rightHas = buttonTypeCountOf(rightForm) > 0;
			} else {
				const attr = observation.rule === "aria_attr" ? key : null;
				if (attr !== null) {
					name = attr;
					word = attr;
					leftHas = attributeOf(leftForm, attr);
					rightHas = attributeOf(rightForm, attr);
				} else {
					const tag =
						observation.rule === "description_list"
							? "dl"
							: observation.rule === "definition_term" || observation.rule === "description_pairs"
								? "dt"
								: observation.rule === "definition_detail"
									? "dd"
									: null;
					if (tag === null) continue;
					name = observation.rule;
					word = observation.rule.replace(/_/g, " ");
					leftHas = tagCountOf(leftForm, tag) > 0;
					rightHas = tagCountOf(rightForm, tag) > 0;
				}
			}
			if (!leftHas && !rightHas) continue;
			const leftEnd = leftHas ? placeEndOf(name, name, observation.a) : null;
			const rightEnd = rightHas ? placeEndOf(name, name, observation.b) : null;
			if (leftEnd !== null || rightEnd !== null) {
				const leftName = leftEnd?.name ?? "";
				const rightName = rightEnd?.name ?? "";
				pushLink(
					"a11y",
					`same:a11y:${name}`,
					linkOf(
						`same:a11y:${name}`,
						laneCaption(
							word,
							leftName,
							rightName,
							observation.state === "match"
								? "same"
								: leftEnd === null || rightEnd === null
									? "oneSided"
									: leftName !== rightName
										? "differs"
										: "same",
						),
						linkToneOf(observation.state),
						leftEnd,
						rightEnd,
						names,
					),
				);
			}
			rowsByCategory["a11y"]?.push({
				name,
				left: leftHas ? { name, ...analysisPlaceOf(observation.a) } : null,
				right: rightHas ? { name, ...analysisPlaceOf(observation.b) } : null,
				shared: leftHas && rightHas,
				same: observation.state === "match",
			});
			if (observation.state === "match") members["a11y"]?.push(name);
			continue;
		}

		if (category === "behavior") {
			if (!isCounted(observation)) continue;
			const isEvent = observation.rule === "event_handler";
			const prefix = isEvent ? "event" : "prop";
			const key = observation.correlationKey ?? "";
			const kind = isEvent ? "event" : "prop";
			if (key === prefix) {
				rowsByCategory["behavior"]?.push({
					name: prefix,
					kind,
					left: null,
					right: null,
					shared: false,
					same: false,
				});
				continue;
			}
			const names = observationNamesOf(observation);
			const name = names.leftName !== "" ? names.leftName : names.rightName;
			if (name === "") continue;
			const endKey = `${prefix}:${name}:${observation.a?.line ?? ""}:${observation.b?.line ?? ""}`;
			const leftEnd = placeEndOf(name, endKey, observation.a);
			const rightEnd = placeEndOf(name, endKey, observation.b);
			if (leftEnd !== null || rightEnd !== null) {
				pushLink(
					"behavior",
					`same:behavior:${prefix}:${name}`,
					linkOf(
						`same:behavior:${prefix}:${name}`,
						laneCaption(
							prefix,
							name,
							name,
							observation.state === "match" ? "same" : leftEnd === null || rightEnd === null ? "oneSided" : "differs",
							observation.x !== undefined && observation.x < 1 ? observation.x : undefined,
						),
						linkToneOf(observation.state),
						leftEnd,
						rightEnd,
						names,
					),
				);
			}
			rowsByCategory["behavior"]?.push({
				name,
				kind,
				left: { name, ...analysisPlaceOf(observation.a) },
				right: { name, ...analysisPlaceOf(observation.b) },
				shared: true,
				same: observation.state === "match",
			});
			if (observation.state === "match") members["behavior"]?.push(name);
		}
	}

	const analysis = buildCuAnalysis(input, rowsByCategory);

	// The ribbons of ONE pair paint top to bottom, so each category's links are
	// sorted by where they sit on the left side, then on the right (report-only:
	// the matcher, the decision-maker and the score never touch this order — it
	// only straightens the painting, and stays stable for equal places).
	// connectionIds keep the order the push gave them, so they stay stable.
	const NO_PLACE = Number.MAX_SAFE_INTEGER;
	const linkRow = (link: PairLink): number => link.left?.line ?? NO_PLACE;
	const linkColumn = (link: PairLink): number => link.right?.line ?? NO_PLACE;
	const orderedLinks: Record<string, PairLink[]> = { ...links };
	for (const category of CU_CATEGORIES) {
		const bucket = links[category];
		if (bucket === undefined) continue;
		orderedLinks[category] = [...bucket].sort((left, right) => linkRow(left) - linkRow(right) || linkColumn(left) - linkColumn(right));
	}

	return {
		links: orderedLinks,
		analysis,
		members: Object.fromEntries(CU_CATEGORIES.map((id) => [id, unique(members[id] ?? [])])),
	};
};

const categoryScoreOf = (categories: readonly CategoryScore[], id: string): CategoryScore | undefined =>
	categories.find((category) => category.id === id);

const analysisSummary = (
	categories: readonly CategoryScore[],
	id: string,
	rows: readonly CuAnalysisRow[],
	extraEvidence: Readonly<Record<string, unknown>> = {},
): CuCategoryAnalysis => {
	const category = categoryScoreOf(categories, id);

	return {
		rows,
		sharedCount: rows.filter((row) => row.shared).length,
		agreedCount: rows.filter((row) => row.same).length,
		leftCount: rows.filter((row) => row.left !== null).length,
		rightCount: rows.filter((row) => row.right !== null).length,
		score: category?.score ?? 0,
		hasEvidence: (category?.n ?? 0) > 0,
		evidence: {
			observations: category?.n ?? 0,
			matched: category?.k ?? 0,
			...extraEvidence,
		},
	};
};

const buildCuAnalysis = (
	input: CuPairDetailsInput,
	rowsByCategory: Readonly<Record<string, readonly CuAnalysisRow[]>>,
): CuAnalysisDocument => {
	const { categories, leftForm, rightForm } = input;
	const rowsOf = (id: string): readonly CuAnalysisRow[] => rowsByCategory[id] ?? [];

	return {
		structure: analysisSummary(categories, "structure", rowsOf("structure"), {
			aCount: leftForm?.tags.length ?? 0,
			bCount: rightForm?.tags.length ?? 0,
		}),
		styles: analysisSummary(categories, "styles", rowsOf("styles"), {
			aCount: leftForm?.styleDecls.length ?? 0,
			bCount: rightForm?.styleDecls.length ?? 0,
		}),
		framework: analysisSummary(categories, "framework", rowsOf("framework"), {
			aCount: componentTagsOf(leftForm).length,
			bCount: componentTagsOf(rightForm).length,
		}),
		a11y: analysisSummary(categories, "a11y", rowsOf("a11y")),
		behavior: analysisSummary(categories, "behavior", rowsOf("behavior")),
	};
};

export { buildCuPairDetails };
