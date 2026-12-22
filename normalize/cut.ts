"use strict";

// packages/component-uniqueness/normalize/cut.ts — the per-pair cut forms.
//
// The record holds the FULL markup now (§1.2: the tap projects what the codec built;
// the form keeps every node). The pair that shares an imported component does not
// compare that component: `cutSharedSubtree` removes from its form every node that
// sits under a usage of a shared target, keeps the usage wrapper itself for the
// framework category (`component_ref`, `component_props`) and takes the expanded
// DOM and CSS with it.
//
// The identity of a usage is the WRITTEN name the source carries: the markup
// node keeps `writtenTag` — the tag the text wrote — and the filter hands over
// the shared targets' symbol halves as the cut names (`filter/same-import.ts`,
// `cutPairForms`). The file half of a §1.3 target (`<file key>#<tag>`) is never
// consulted: two files that reach one component spell its tag the same way, and
// that written tag is the one name the cut can match on both forms.

import type { CuMarkupNode, CuNodeForm, CuRecordForm, CuStyleBlock, CuTagElement } from "./tap.js";
import type { CanonicalCssDecl } from "@md-code/utils/normalize";

/**
 * Does this markup node carry a usage of one of the written names? A usage is a
 * reference node (`reference === true`): `writtenTag` is the name the file WROTE
 * and `component` the name the codec resolved it to; the written name the
 * filter handed over came from the same source, so the two spellings match. A
 * native tag (a `global#…` target) never reaches this name set.
 */
const isSharedUsage = (node: CuMarkupNode, names: ReadonlySet<string>): boolean => {
	if (node.reference !== true) return false;
	for (const name of [node.writtenTag, node.component]) {
		if (name !== null && name !== undefined && names.has(name)) return true;
	}

	return false;
};

const cutTagsOf = (form: CuRecordForm, names: ReadonlySet<string>): { tags: string[]; elements: CuTagElement[] } => {
	const out: string[] = [];
	const elements: CuTagElement[] = [];
	const walk = (node: CuMarkupNode): void => {
		if (isSharedUsage(node, names)) return;
		if (node.reference !== true) {
			out.push(node.tag);
			elements.push({ tag: node.tag, origin: node.origin });
		}
		for (const child of node.children) walk(child);
	};
	for (const root of form.markup) walk(root);
	return { tags: out, elements };
};

const cutNodesOf = (form: CuRecordForm, names: ReadonlySet<string>): readonly CuNodeForm[] => {
	const out: CuNodeForm[] = [];
	const walk = (node: CuMarkupNode): void => {
		// The usage wrapper stays (framework reads it); its expanded body is cut.
		out.push({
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
		if (isSharedUsage(node, names)) return;
		for (const child of node.children) walk(child);
	};
	for (const root of form.markup) walk(root);
	return out;
};

const markupOfNode = (node: CuMarkupNode, names: ReadonlySet<string>): CuMarkupNode => ({
	tag: node.tag,
	...(node.writtenTag === undefined ? {} : { writtenTag: node.writtenTag }),
	attributes: node.attributes,
	line: node.line,
	origin: node.origin,
	children: isSharedUsage(node, names) ? [] : node.children.map((child) => markupOfNode(child, names)),
	...(node.codeName === undefined ? {} : { codeName: node.codeName }),
	...(node.via === undefined ? {} : { via: node.via }),
	...(node.component === undefined ? {} : { component: node.component }),
	...(node.reference === undefined ? {} : { reference: node.reference }),
	...(node.text === undefined ? {} : { text: node.text }),
	...(node.decls === undefined || isSharedUsage(node, names) ? {} : { decls: node.decls }),
});

const styleBlocksOfNode = (node: CuMarkupNode, localKey: string, blocks: CuStyleBlock[], names: ReadonlySet<string>): void => {
	if (isSharedUsage(node, names)) return;
	if ((node.decls?.length ?? 0) > 0) {
		blocks.push({
			localKey,
			name: node.via !== undefined && node.via.length > 0 ? (node.via[0] ?? node.writtenTag ?? node.tag) : (node.writtenTag ?? node.tag),
			decls: node.decls ?? [],
		});
	}
	for (const child of node.children) styleBlocksOfNode(child, localKey, blocks, names);
};

/** Do any markup nodes carry a usage of one of the written names? */
const hasSharedUsage = (form: CuRecordForm, names: ReadonlySet<string>): boolean => {
	const walk = (node: CuMarkupNode): boolean => {
		if (isSharedUsage(node, names)) return true;
		for (const child of node.children) {
			if (walk(child)) return true;
		}

		return false;
	};
	for (const root of form.markup) {
		if (walk(root)) return true;
	}

	return false;
};

/**
 * The form of ONE record with every usage of a shared target cut: the usage
 * wrapper stays (the framework category keeps the component reference and its
 * props), its expanded children GO, and with them their tags, nodes, markup
 * subtrees and declarations. `own` declarations of the record stay — its own
 * Tailwind and styled blocks were written by the record, not by the shared
 * component.
 *
 * `names` are the written names the pair shares: the `#` symbol halves of the
 * interned targets the pair's `call`/`framework` edges hold
 * (`filter/same-import.ts`, `cutPairForms`) — the tag the source wrote, the one
 * name the cut matches on both records' forms. The file half of a §1.3 target
 * (`<file key>#<tag>`) is never consulted: two files that reach one component
 * spell its tag the same way.
 */
export const cutSharedSubtree = (form: CuRecordForm, names: readonly string[]): CuRecordForm => {
	const set = new Set<string>(names);
	if (!hasSharedUsage(form, set)) return form;
	const markup = form.markup.map((root) => markupOfNode(root, set));
	const styleBlocks: CuStyleBlock[] = [];
	for (const root of markup) styleBlocksOfNode(root, form.localKey, styleBlocks, set);
	const styleDecls: CanonicalCssDecl[] = [];
	for (const block of styleBlocks) styleDecls.push(...block.decls);
	const cut = cutTagsOf(form, set);

	return {
		...form,
		tags: cut.tags,
		tagElements: cut.elements,
		nodes: cutNodesOf(form, set),
		markup,
		styleBlocks,
		styleDecls,
	};
};
