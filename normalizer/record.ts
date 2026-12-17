"use strict";

// ── THE RECORDS this product's normalizer answers with ──────────────────────
//
// One indexed file becomes a list of comparable components. The shapes here are
// the pipeline's INPUT types: the parser produces them, the filter/matcher/
// decision-maker read them, the page draws them. No behaviour lives here.

import type { ComponentRecord } from "./candidate";

/** One component as the normalizer STORES it: the record and the names it renders. The form carries
 * NO `id`, `path` or `sourceFile` — the form says WHAT the component is, never WHERE. The workflow's
 * `componentOf` rebuilds all three at read time from the row, so the pair side keeps the fields it
 * has today. */
export interface NormalizedComponent extends ComponentRecord {
	readonly line: number;
	/** Every component name this declaration renders: the filter intersects it with the canonical names. */
	readonly usedNames: readonly string[];
	/** The component's own lines, cut from the text the controller read (the page draws them). */
	readonly span: { readonly startLine: number; readonly endLine: number; readonly lines: readonly string[] };
}

/** One file's normalized data: the path, and every comparable component in it.
 * The components are the pair side: the workflow's `componentOf` has refilled
 * `id`, `path` and `sourceFile` from the stored row, so the pipeline reads the
 * three it has today even though the stored form carries none of them. */
export interface NormalizedFileData {
	readonly path: string;
	readonly components: readonly (NormalizedComponent & {
		readonly id: string;
		readonly path: string;
		readonly sourceFile: string;
	})[];
}
