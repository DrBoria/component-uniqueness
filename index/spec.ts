"use strict";

// packages/component-uniqueness/index/spec.ts — the key declaration of the PostingCSR
// and EdgeCSR of the CU namespace (§1.2, `index/spec.ts`).
//
// The keys are declared here as the contract of what the matcher reads and what
// the postings contain: one entry per key shape, with the category it answers to.
// The kinds come from the parser's vocabulary through the parser (§1.3):
//   dom    — the tag of a JSX element (the markup codec's tree);
//   styles — the property and the value of a CSS declaration (the styles codec);
//   fw     — the framework component name (the markup codec's relations).

/** The category a key answers to (§4.1–4.4). */
export type CuSpecCategory = "dom" | "styles" | "fw";

/** One declared key shape: the category and the field name of the matcher. */
export interface CuKeySpec {
	readonly category: CuSpecCategory;
	readonly field: string;
}

/**
 * The key specs of the CU namespace.
 */
export const CU_KEY_SPEC: Readonly<Record<CuSpecCategory, readonly CuKeySpec[]>> = {
	dom: [{ category: "dom", field: "tag" }],
	styles: [
		{ category: "styles", field: "prop" },
		{ category: "styles", field: "exact" },
	],
	fw: [{ category: "fw", field: "comp" }],
};

/** The key prefixes in their document form (§5). */
export const KEY_PREFIX: Readonly<Record<CuSpecCategory, string>> = {
	dom: "cu:dom",
	styles: "cu:styles",
	fw: "cu:fw",
};