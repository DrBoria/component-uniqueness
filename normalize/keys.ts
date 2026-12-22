"use strict";

// packages/component-uniqueness/normalize/keys.ts — the ONE place the CU stream-2
// keys are produced (§2.6 step 3: "no value is duplicated in both streams").
// The keys are derived from the FINISHED projection (`CuRecordForm`) only:
//   cu:dom:tag:<tag>              — the tag of every markup node;
//   cu:styles:prop:<prop>         — the presence of a CSS property;
//   cu:styles:exact:<prop>=<val>  — the exact token when it is not a theme expression;
//   cu:fw:comp:<Name>             — an uppercase tag (a component reference).
// The tap calls this at write time and `reindexFromStream1` calls it at L2
// reindex time (zero TS parsing): one derivation path, never two.

import { blake2b64 } from "@md-code/utils/hash/layer-hash";
import type { CanonicalCssDecl } from "@md-code/utils/normalize";

import type { CuConfig } from "@md-code/component-uniqueness/config/schema";
import type { CuSpecCategory } from "@md-code/component-uniqueness/index/spec";
import { KEY_PREFIX } from "@md-code/component-uniqueness/index/spec";

/** One posting: the hashed key string and how many times the form holds it. */
export interface CuPosting {
	readonly keyHash: bigint;
	readonly count: number;
}

/** The projection fields the CU keys are derived from — a subset of `CuRecordForm`. */
export interface CuKeyedForm {
	readonly localKey: string;
	readonly tags: readonly string[];
	readonly nodes: readonly {
		readonly tag: string;
		readonly reference?: boolean;
		readonly component?: string | null;
	}[];
	readonly styleBlocks: readonly {
		readonly localKey: string;
		readonly decls: readonly CanonicalCssDecl[];
	}[];
}

interface CuKeyBucket {
	readonly category: CuSpecCategory;
	readonly keyString: string;
	count: number;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is readonly string[] =>
	Array.isArray(value) && (value as readonly unknown[]).every((entry) => typeof entry === "string");

const isCssDecl = (value: unknown): value is CanonicalCssDecl =>
	isRecord(value) &&
	typeof value["prop"] === "string" &&
	typeof value["rawText"] === "string" &&
	typeof value["isThemeExpr"] === "boolean";

const isNode = (value: unknown): value is { readonly tag: string } =>
	isRecord(value) && typeof value["tag"] === "string";

const isStyleBlock = (value: unknown): value is { readonly localKey: string; readonly decls: readonly CanonicalCssDecl[] } =>
	isRecord(value) &&
	typeof value["localKey"] === "string" &&
	Array.isArray(value["decls"]) &&
	(value["decls"] as readonly unknown[]).every((decl) => isCssDecl(decl));

const isKeyedForm = (value: unknown): value is CuKeyedForm =>
	isRecord(value) &&
	typeof value["localKey"] === "string" &&
	isStringArray(value["tags"]) &&
	Array.isArray(value["nodes"]) &&
	(value["nodes"] as readonly unknown[]).every((node) => isNode(node)) &&
	Array.isArray(value["styleBlocks"]) &&
	(value["styleBlocks"] as readonly unknown[]).every((block) => isStyleBlock(block));

const pushKey = (list: CuKeyBucket[], category: CuSpecCategory, keyString: string): void => {
	const existing = list.find((key) => key.category === category && key.keyString === keyString);
	if (existing !== undefined) existing.count += 1;
	else list.push({ category, keyString, count: 1 });
};

const postStyleKey = (list: CuKeyBucket[], decl: CanonicalCssDecl): void => {
	// cu:styles:prop:<prop> — presence of the property.
	pushKey(list, "styles", `${KEY_PREFIX.styles}:prop:${decl.prop}`);
	// cu:styles:exact:<prop>=<value> — the exact value when it is not a theme expression.
	if (!decl.isThemeExpr && decl.rawText.trim().length > 0) {
		pushKey(list, "styles", `${KEY_PREFIX.styles}:exact:${decl.prop}=${decl.rawText.trim()}`);
	}
};

const isComponentTag = (tag: string): boolean =>
	tag.length > 0 && tag[0] === tag[0].toUpperCase() && tag[0] !== tag[0].toLowerCase();

/**
 * Derive the CU stream-2 postings from the finished projection (a decoded
 * `CuRecordForm`): the markup tags, the record's CSS declarations (every styled
 * block the component renders plus its own Tailwind declarations), component refs.
 */
export const cuPostingsOfForm = (form: unknown, _config: CuConfig): readonly CuPosting[] => {
	if (!isKeyedForm(form)) {
		throw new Error("cuPostingsOfForm: the form is not a CU record projection");
	}
	const keys: CuKeyBucket[] = [];
	for (const node of form.nodes) {
		if (node.reference === true) continue;
		pushKey(keys, "dom", `${KEY_PREFIX.dom}:tag:${node.tag}`);
	}
	for (const block of form.styleBlocks) {
		for (const decl of block.decls) postStyleKey(keys, decl);
	}
	for (const node of form.nodes) {
		const component = node.component;
		if (component !== null && component !== undefined) {
			pushKey(keys, "fw", `${KEY_PREFIX.fw}:comp:${component}`);
			continue;
		}
		if (node.reference !== true && isComponentTag(node.tag)) {
			pushKey(keys, "fw", `${KEY_PREFIX.fw}:comp:${node.tag}`);
		}
	}
	return keys.map((key) => ({ keyHash: blake2b64(key.keyString), count: key.count }));
};
