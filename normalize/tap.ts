"use strict";

// packages/component-uniqueness/normalize/tap.ts — the CU product's tap (§1.2, §2.3
// step 3: "one SourceFile — one normal form — four projections").
//
// The tap is a `NormalizerTap<CuConfig>`: it PROJECTS the finished normal form.
// The level-1 codec of `@md-code/utils` built every piece once (§1.2), and the
// tap reads the pieces from the `NormalizedFile`:
//   component pieces — `CanonicalHtmlTree` (the JSX tree of the piece, with
//     styled blocks resolved to their base tags, Tailwind classes turned into
//     declarations, imported component bodies expanded and their nodes carrying
//     the root usage line, `codeName` and `via` chain) plus the declarations
//     those nodes carry;
//   style pieces     — a styled block no component renders stays its own record.
//
// Stream 1 — the record form: the tags, nodes and declarations the product reads.
// Stream 2 — the keys derived from that form by `cuPostingsOfForm` (`./keys.ts`),
// the ONE place the CU keys are produced (§2.6 step 3).
//
// The form holds the FULL markup: the tap projects what the codec built, every node and
// every declaration, and the report needs the whole tree. A pair that shares an imported
// component is cut AFTER pair selection, by the same-import filter
// (`filter/same-import.ts`) and the per-pair cut forms (`./cut.ts`): the pair is not
// refused, its structure/styles/a11y categories observe nothing of the shared component
// and the usage wrapper stays for the framework category. The tap reads no sharedness
// here — the batch-scoped `RelationResolutions` the runner hands it are unused.

import type { TypeChecker } from "ts-morph";
import type { EmittedRecord, NormalizedFile, NormalizedPiece, NormalizerTap, RelationResolutions } from "@md-code/eslint-plugin/rule/types";
import type { CanonicalCssDecl, OriginSpan } from "@md-code/utils/normalize";
import type { CanonicalHtmlAttr, CanonicalHtmlNode, CanonicalHtmlTree } from "@md-code/utils/normalize/markup";

import { CU_NAMESPACE, CU_READS } from "@md-code/component-uniqueness/config/schema";
import type { CuConfig } from "@md-code/component-uniqueness/config/schema";
import { cuPostingsOfForm } from "./keys.js";

// --- the record the tap emits -----------------------------------------------------

/**
 * One markup node of the record, as its projection keeps it: the tag, the
 * attributes the source wrote and the marks of an expanded node (`component`,
 * `codeName`, `via`, `reference`). The matcher categories read it: structure
 * (the native tags), framework (the component references and their props), a11y
 * (the attributes and the tag of the real node), behavior (the handlers).
 */
export interface CuNodeForm {
	readonly tag: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly writtenTag?: string;
	readonly component?: string | null;
	readonly codeName?: string | null;
	readonly via?: readonly string[];
	readonly reference?: boolean;
	/** The span of the written element — its whole opening tag (0-based, end
	 *  exclusive) — the place the observations of this node carry (§5.0). */
	readonly origin?: OriginSpan;
	readonly text?: string;
}

/** One styled block a component record owns: its piece key, name and declarations. */
export interface CuStyleBlock {
	readonly localKey: string;
	readonly name: string;
	readonly decls: readonly CanonicalCssDecl[];
}

/**
 * One markup node WITH its place in the tree: the tag, the attributes, the
 * source line the codec reported for it, its children, the expansion marks and
 * the resolved CSS declarations attached to it. The flat `nodes` list the
 * matchers read stays flat; this is the same tree kept nested, for every
 * reader that needs depth and the code line (the report's snapshot and styles
 * boards).
 */
export interface CuMarkupNode {
	readonly tag: string;
	readonly writtenTag?: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly line: number;
	/** The span of the written element — its whole opening tag (0-based, end exclusive). */
	readonly origin: OriginSpan;
	readonly children: readonly CuMarkupNode[];
	readonly codeName?: string | null;
	readonly via?: readonly string[];
	readonly component?: string | null;
	readonly reference?: boolean;
	readonly text?: string;
	readonly decls?: readonly CanonicalCssDecl[];
}

/** One counted element of a record's projection: its tag and the span of the
 *  element it was written as (§5.0: every element carries its place, the tag
 *  element list is parallel to `tags`). */
export interface CuTagElement {
	readonly tag: string;
	readonly origin: OriginSpan;
}

export interface CuRecordForm {
	readonly localKey: string;
	readonly name: string;
	readonly lineStart: number;
	readonly lineEnd: number;
	readonly lines: { readonly start: number; readonly end: number };
	readonly kindCode: number;
	readonly tags: readonly string[];
	/** The elements `tags` counts, in document order, each with the line it was
	 * written on (§5.0: the element list of the structure category — the place
	 * the `dom_tag` observation carries; parallel to `tags`, one entry per tag). */
	readonly tagElements: readonly CuTagElement[];
	readonly nodes: readonly CuNodeForm[];
	/** The markup tree, nested, one node per line. */
	readonly markup: readonly CuMarkupNode[];
	readonly styleBlocks: readonly CuStyleBlock[];
	readonly styleDecls: readonly CanonicalCssDecl[];
	readonly dialect: string | null;
}

export interface CuEmittedRecord extends EmittedRecord {
	readonly stream1Form: CuRecordForm;
}

// --- the projections ----------------------------------------------------------------

const isComponentTag = (tag: string): boolean => {
	const first = tag.charAt(0);
	return first.length > 0 && first === first.toUpperCase() && first !== first.toLowerCase();
};

const isNativeNode = (node: CanonicalHtmlNode): boolean =>
	node.reference !== true && !isComponentTag(node.tag) && !node.tag.includes(".");

const collectTags = (node: CanonicalHtmlNode, tags: string[], elements: CuTagElement[]): void => {
	if (isNativeNode(node)) {
		tags.push(node.tag);
		elements.push({ tag: node.tag, origin: node.origin });
	}
	for (const child of node.children) collectTags(child, tags, elements);
};

const collectNodes = (node: CanonicalHtmlNode, nodes: CuNodeForm[]): void => {
	nodes.push(nodeFormOf(node));
	for (const child of node.children) collectNodes(child, nodes);
};

const markupOfNode = (node: CanonicalHtmlNode): CuMarkupNode => ({
	tag: node.tag,
	...(node.writtenTag === undefined ? {} : { writtenTag: node.writtenTag }),
	attributes: node.attributes,
	line: node.line,
	origin: node.origin,
	children: node.children.map((child) => markupOfNode(child)),
	...(node.codeName === undefined ? {} : { codeName: node.codeName }),
	...(node.via === undefined ? {} : { via: node.via }),
	...(node.component === undefined ? {} : { component: node.component }),
	...(node.reference === undefined ? {} : { reference: node.reference }),
	...(node.text === undefined ? {} : { text: node.text }),
	...(node.decls === undefined ? {} : { decls: node.decls }),
});

const nodeFormOf = (node: CanonicalHtmlNode): CuNodeForm => ({
	tag: node.tag,
	attributes: node.attributes,
	...(node.writtenTag === undefined ? {} : { writtenTag: node.writtenTag }),
	...(node.component === undefined ? {} : { component: node.component }),
	...(node.codeName === undefined ? {} : { codeName: node.codeName }),
	...(node.via === undefined ? {} : { via: node.via }),
	...(node.reference === undefined ? {} : { reference: node.reference }),
	...(node.text === undefined ? {} : { text: node.text }),
	origin: node.origin,
});

const styleBlocksOfNode = (node: CuMarkupNode, localKey: string, blocks: CuStyleBlock[]): void => {
	if ((node.decls?.length ?? 0) > 0) {
		blocks.push({
			localKey,
			name: node.via !== undefined && node.via.length > 0 ? (node.via[0] ?? node.writtenTag ?? node.tag) : (node.writtenTag ?? node.tag),
			decls: node.decls ?? [],
		});
	}
	for (const child of node.children) styleBlocksOfNode(child, localKey, blocks);
};

const markupOf = (piece: NormalizedPiece): CanonicalHtmlTree | null => {
	const canonical = piece.canonical;
	if (canonical === null || typeof canonical !== "object" || Array.isArray(canonical)) return null;
	if ("roots" in canonical) return canonical as CanonicalHtmlTree;
	if ("markup" in canonical) {
		const nested = (canonical as { readonly markup?: unknown }).markup;
		if (nested !== null && typeof nested === "object" && "roots" in nested) return nested as CanonicalHtmlTree;
	}
	return null;
};

const cssDeclsOf = (piece: NormalizedPiece): readonly CanonicalCssDecl[] => {
	const canonical = piece.canonical;
	if (Array.isArray(canonical)) return canonical as readonly CanonicalCssDecl[];
	if (canonical !== null && typeof canonical === "object" && "tailwindDecls" in canonical) {
		const decls = (canonical as { readonly tailwindDecls?: unknown }).tailwindDecls;
		if (Array.isArray(decls)) return decls as readonly CanonicalCssDecl[];
	}
	return [];
};

/** The dialect the declarations were written in (`styled-components`, `tailwind`, `mixed`). */
const dialectOf = (decls: readonly CanonicalCssDecl[]): string | null => {
	if (decls.length === 0) return null;
	const dialects = new Set(decls.map((decl) => decl.sourceDialect));
	if (dialects.size === 1) return [...dialects][0] ?? null;
	return "mixed";
};

// --- the tap ------------------------------------------------------------------------

/**
 * The CU tap: from one NormalizedFile to the records of its components and any
 * styled block no component renders. The markup codec built the tree, resolved
 * the styled blocks, converted Tailwind classes and expanded the imported
 * component bodies; the tap reads them from the `NormalizedFile` and projects
 * them into the record form and the posting keys (§2.3 step 3).
 */
export const cuNormalizerTap: NormalizerTap<CuConfig> = {
	namespace: CU_NAMESPACE,
	needsTypeChecker: true,
	extract: (
		file: NormalizedFile,
		_checker: TypeChecker | null,
		config: CuConfig,
		_resolutions: RelationResolutions,
	): readonly EmittedRecord[] => {
		const records: CuEmittedRecord[] = [];

		// Which styled pieces of the file some component piece renders through the
		// codec's `call`/`framework` relations. A rendered styled block lives in the
		// component's record; an unrendered one stays its own record (§1.2 201/202).
		const styledByLocalKey = new Map<string, NormalizedPiece>();
		for (const piece of file.pieces) {
			if (piece.sourceKind === "styled") styledByLocalKey.set(piece.localKey, piece);
		}
		const renderedStyledKeys = new Set<string>();
		for (const piece of file.pieces) {
			if (!CU_READS.includes(piece.sourceKind)) continue;
			if (markupOf(piece) === null) continue;
			for (const relation of file.relations) {
				if (relation.from !== piece.localKey) continue;
				if (relation.kind !== "call" || relation.subkind !== "framework") continue;
				const styled = styledByLocalKey.get(relation.target);
				if (styled !== undefined) renderedStyledKeys.add(styled.localKey);
			}
		}

		for (const piece of file.pieces) {
			if (!CU_READS.includes(piece.sourceKind)) continue;
			if (piece.sourceKind === "styled" && renderedStyledKeys.has(piece.localKey)) continue;
			const tags: string[] = [];
			const tagElements: CuTagElement[] = [];
			const nodes: CuNodeForm[] = [];
			const markup: CuMarkupNode[] = [];
			const styleBlocks: CuStyleBlock[] = [];

			const tree = markupOf(piece);
			if (tree !== null) {
				for (const root of tree.roots) collectTags(root, tags, tagElements);
				for (const root of tree.roots) collectNodes(root, nodes);
				for (const root of tree.roots) markup.push(markupOfNode(root));
				for (const root of markup) styleBlocksOfNode(root, piece.localKey, styleBlocks);
			}
			const ownDecls = cssDeclsOf(piece);
			if (ownDecls.length > 0 && tree === null) {
				styleBlocks.push({ localKey: piece.localKey, name: piece.name, decls: ownDecls });
			}
			const styleDecls: CanonicalCssDecl[] = [];
			for (const block of styleBlocks) styleDecls.push(...block.decls);

			// No markup and no style content — skip.
			if (nodes.length === 0 && styleDecls.length === 0) continue;

			const form: CuRecordForm = {
				localKey: piece.localKey,
				name: piece.name,
				lineStart: piece.lineStart,
				lineEnd: piece.lineEnd,
				lines: { start: piece.lineStart, end: piece.lineEnd },
				kindCode: piece.kindCode,
				tags,
				tagElements,
				nodes,
				markup,
				styleBlocks,
				styleDecls,
				dialect: dialectOf(styleDecls),
			};

			records.push({
				localKey: piece.localKey,
				parentLocalKey: piece.parentLocalKey,
				kindCode: piece.kindCode,
				name: piece.name,
				lineStart: piece.lineStart,
				lineEnd: piece.lineEnd,
				sizeMetric: piece.sizeMetric,
				formHash: piece.formHash,
				stream1Form: form,
				stream2Postings: cuPostingsOfForm(form, config),
			});
		}

		return records;
	},
};
