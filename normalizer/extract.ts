"use strict";

// ── THE PURE §5.4 PASS ───────────────────────────────────────────────────────
//
// One file, one answer: the ts-morph `SourceFile` and the worker's `TypeChecker`
// in, the entity rows and the forms this product's pipeline reads out. No module
// state, no `Project`, no `Program`: the worker owns both and calls this once
// per file per batch. The identity of an imported declaration is answered by the
// checker itself (`normalizer/identity.ts`), never by a graph this file holds.

import type { SourceFile, TypeChecker } from "ts-morph";
import type { NormalizedEntityOutput } from "@md-code/eslint-plugin/rule/types";

import { NORMALIZER_ID, NORMALIZER_VERSION } from "@md-code/component-uniqueness/constants";

import { buildCandidate } from "./candidate";
import type { ComponentRecord } from "./candidate";
import { isPascalCase } from "./dom";
import { checkerResolverOf } from "./identity";
import type { NormalizedComponent } from "./record";
import { parseComponents } from "./react";
import type { TreeLimits } from "./react";
import { buildStyledResolver } from "./resolver";

/** The styled-components resolver parses TypeScript only; build it once per process. */
let styledResolver: ReturnType<typeof buildStyledResolver> | null = null;

/** The styled-components resolver, built on first use. */
const resolver = (): ReturnType<typeof buildStyledResolver> => {
	if (styledResolver === null) styledResolver = buildStyledResolver();

	return styledResolver;
};

/** Every name an authored tree renders: written tags, resolved `via` chains and explicit component names. */
const usedNamesOf = (tree: { component?: string | null; tag?: string; via?: readonly string[]; children?: readonly unknown[] } | null | undefined, out = new Set<string>()): Set<string> => {
	if (!tree) return out;
	if (typeof tree.component === "string" && tree.component.length > 0) out.add(tree.component);
	if (typeof tree.tag === "string" && isPascalCase(tree.tag)) out.add(tree.tag);
	for (const name of tree.via ?? []) out.add(name);
	for (const child of tree.children ?? []) {
		usedNamesOf(child as { component?: string | null; tag?: string; via?: readonly string[]; children?: readonly unknown[] }, out);
	}

	return out;
};

/** The lines of one declaration, cut from the text the controller read. */
const spanOf = (text: string, line: number, endLine: number): { startLine: number; endLine: number; lines: readonly string[] } => {
	const all = text.split(/\r?\n/);
	const startLine = Math.max(1, Math.min(all.length, line));
	const lastLine = Math.max(startLine, Math.min(all.length, endLine));

	return { startLine, endLine: lastLine, lines: all.slice(startLine - 1, lastLine) };
};

/** The entity row + the form the pipeline reads, for ONE parsed component of the current file. */
const componentOf = (component: ComponentRecord, file: string, row: number, text: string): { entity: NormalizedEntityOutput["entity"]; form: NormalizedComponent } => {
	const built = buildCandidate(component, null);
	const line = built.line ?? 1;
	const endLine = built.endLine ?? line;

	// The stored form carries NO `id`, `path` or `sourceFile`: the form says WHAT
	// the component is, never WHERE. The workflow's `componentOf` rebuilds all
	// three at read time from the row the index stores, so the pair side keeps
	// the fields it has today.
	const form: NormalizedComponent = {
		...built,
		line,
		endLine,
		usedNames: [...usedNamesOf(built.tree ?? built.rawTree ?? null)].sort(),
		span: spanOf(text, line, endLine),
	};

	return {
		entity: {
			entity_id: row,
			file_id: 0,
			parent_entity_id: null,
			rule_mask: 0,
			kind: 0,
			name: built.name,
			line_start: line,
			line_end: endLine,
			member_count: 0,
			symbol_uid: null,
		},
		form,
	};
};

/**
 * ONE file to its rows: every comparable component this file declares, as the
 * §5.4 entities the worker stores and the forms the workflow rebuilds. The path
 * is the one the worker reads the text under; the identity of an imported
 * declaration is resolved by the checker, so nothing here reads a graph.
 *
 * The limits come from the product's own option tree, reached through the
 * closure `rules/index.ts` builds — a function of two parameters, `(sourceFile,
 * checker)`, with no carrier and no third argument.
 */
const normalizeWith = (limits: TreeLimits) => (sourceFile: SourceFile, checker: TypeChecker): NormalizedEntityOutput[] => {
	const file = sourceFile.getFilePath();
	const text = sourceFile.getFullText();
	const components = parseComponents(file, null, {
		styledResolver: resolver(),
		identityResolver: checkerResolverOf(sourceFile, checker),
		limits,
	}, text);

	return components.map((component, position) => componentOf(component, file, position, text));
};

export { NORMALIZER_ID, NORMALIZER_VERSION, normalizeWith };
export type { NormalizedComponent };
