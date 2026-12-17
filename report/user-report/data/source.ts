"use strict";

// Reading the two sides of a diff. A span is the real lines of the file at the
// numbers the parser reported, so the viewer shows the code AS THE FILE HAS IT.
//
// The lines come from the normalized data alone: `useComponentSpans` hands the
// page every span the normalizer already kept, and a place without one is drawn
// as missing. Nothing here opens a file — a warm run has no text of its own and
// goes back to no source.

import * as path from "node:path";

/** One span as the page draws it: the real lines at their numbers. */
type Span = { startLine: number; endLine: number; lines: { no: number; text: string }[]; missing: boolean };

let injected: Map<string, Span> | null = null;

/** Hand the page the spans the normalizer read: `absolute path:line` → its lines. */
const useComponentSpans = (
	components: readonly { readonly path: string; readonly line: number; readonly span: { readonly startLine: number; readonly endLine: number; readonly lines: readonly string[] } }[],
	root: string,
): void => {
	const map = new Map<string, Span>();
	for (const component of components) {
		const absPath = path.resolve(root, component.path);
		const lines = component.span.lines.map((text, index) => ({ no: component.span.startLine + index, text }));
		map.set(`${absPath}:${component.line}`, {
			startLine: component.span.startLine,
			endLine: component.span.endLine,
			lines,
			missing: false,
		});
	}
	injected = map;
};

const spanOf = (absPath, startLine, endLine) => {
	const known = injected?.get(`${absPath}:${startLine ?? 1}`);
	if (known !== undefined) return known;

	const from = Math.max(1, Number(startLine ?? 1));
	const to = Math.max(from, Number(endLine ?? from));

	return { startLine: from, endLine: to, lines: [], missing: true };
};

export { spanOf, useComponentSpans };
