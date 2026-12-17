"use strict";

// THE FILTER: the pairs to judge, and the questions that express the user's
// INTENT, answered before the matchers see a pair (a composition and a shared
// usage are not copies; two files declared known duplicates excuse each other).
// It runs after normalization and before matching: the pairs are assembled from
// the normalized data by blocking keys here, and every rejection — the two
// chain entries below and `knownDuplicates` — lives here, never in a matcher or
// in the decision-maker.
//
// No filter here is a hidden threshold: each one answers a question about what
// the two components ARE, never how similar they look.

import * as dropSameImport from "@md-code/component-uniqueness/filter/same-import";
import * as dropUsages from "@md-code/component-uniqueness/filter/usages";
import { isKnownDuplicate } from "@md-code/component-uniqueness/filter/known-duplicates";
import { canSeeCanon, inComponentsFolder } from "@md-code/component-uniqueness/config/paths";
import type { NormalizedComponent, NormalizedFileData } from "@md-code/component-uniqueness/normalizer/record";

/** One component as the verdict pipeline reads it: its normalized data, its layer, the canon it renders, and the identity `componentOf` refills at read time (`id`, `path`, `sourceFile`) — the stored form carries no path. */
export type CorpusComponent = NormalizedComponent & {
	readonly id: string;
	readonly path: string;
	readonly sourceFile: string;
	readonly canonical: boolean;
	readonly usesCanonical: readonly string[];
};

/** The comparable corpus of one run: every normalized component, once. */
export type Corpus = {
	readonly root: string;
	readonly files: readonly string[];
	readonly components: readonly CorpusComponent[];
	readonly canonicalNames: ReadonlySet<string>;
};

/**
 * The corpus: every file normalized, its components split by layer, and each one
 * told which canonical declarations it renders. A component declared inside a
 * configured folder is a reference; everything else is application code.
 */
export const corpusOf = (files: readonly NormalizedFileData[], folders: readonly string[], root: string): Corpus => {
	const names = new Set<string>();
	for (const file of files) {
		if (!inComponentsFolder(file.path, [...folders])) continue;
		for (const component of file.components) names.add(component.name);
	}
	const components: CorpusComponent[] = [];
	for (const file of files) {
		const canonical = inComponentsFolder(file.path, [...folders]);
		for (const component of file.components) {
			const usesCanonical = (component.usedNames ?? []).filter((name) => names.has(name));
			components.push({ ...component, canonical, usesCanonical });
		}
	}

	return { root, files: files.map((file) => file.path), components, canonicalNames: names };
};

/** One candidate and the canonical it is compared with: the unit every later step reads. */
export interface Pair {
	readonly app: CorpusComponent;
	readonly canon: CorpusComponent;
}

/** One pair the filter set aside: the two sides, the filter that refused it and its sentence. */
export interface Dropped {
	readonly app: CorpusComponent;
	readonly canon: CorpusComponent;
	readonly filter: string;
	readonly reason: string;
}

/** What the filter answers: the pairs the matchers may read, and the pairs it set aside. */
export interface Filtered {
	readonly kept: readonly Pair[];
	readonly dropped: readonly Dropped[];
}

const FILTERS = [dropUsages, dropSameImport];

/** Every tag of one rendered tree, as the blocking keys a pair may share. */
const tagsOf = (node: unknown, out: Set<string>): void => {
	if (node === null || typeof node !== "object") return;
	const tag = Reflect.get(node, "tag");
	if (typeof tag === "string" && tag.length > 0) out.add(tag);
	const children = Reflect.get(node, "children");
	if (Array.isArray(children)) for (const child of children) tagsOf(child, out);
};

/** The blocking keys of one component: what two components must share to be compared. */
const featureKeysOf = (entity: CorpusComponent): string[] => {
	const keys = new Set<string>([`name:${String(entity.name).toLowerCase()}`]);
	const tags = new Set<string>();
	tagsOf(entity.dom?.tree, tags);
	for (const tag of tags) keys.add(`tag:${tag}`);
	for (const token of entity.rawClasses ?? []) keys.add(`cls:${token}`);
	for (const prop of entity.framework?.props ?? []) keys.add(`prop:${prop}`);
	for (const event of entity.framework?.events ?? []) keys.add(`evt:${event}`);

	return [...keys];
};

/**
 * THE PAIRS OF ONE CORPUS, joined by blocking keys: a component is compared only
 * with the canonical declarations it shares a name, a rendered tag, a class
 * token, a prop or an event with. `canSeeCanon` is the only rule about WHICH
 * canonical a path may duplicate, and a declaration is never compared with
 * another declaration of its own file (a wrapper and the thing it wraps are one
 * shape, not two copies of it).
 */
export const pairsOf = (corpus: Corpus, componentsFolder: readonly string[]): Pair[] => {
	const byKey = new Map<string, string[]>();
	const keysById = new Map<string, string[]>();
	const byId = new Map<string, CorpusComponent>();
	for (const entity of corpus.components) {
		byId.set(entity.id, entity);
		const keys = featureKeysOf(entity);
		keysById.set(entity.id, keys);
		for (const key of keys) byKey.set(key, [...(byKey.get(key) ?? []), entity.id]);
	}
	const pairs: Pair[] = [];
	for (const app of corpus.components) {
		const near = new Set<string>();
		for (const key of keysById.get(app.id) ?? []) for (const id of byKey.get(key) ?? []) near.add(id);
		for (const id of near) {
			const canon = byId.get(id);
			if (canon === undefined || canon.canonical !== true || canon.id === app.id) continue;
			if (canon.path === app.path) continue;
			if (!canSeeCanon(app.path, canon.path, [...componentsFolder])) continue;
			pairs.push({ app, canon });
		}
	}

	return pairs;
};

const knownTest = (pair: Pair, knownDuplicates: readonly string[]): string | null =>
	isKnownDuplicate(pair.app.path, pair.canon.path, knownDuplicates)
		? `${pair.app.path} and ${pair.canon.path} are declared known duplicates`
		: null;

/** The pair chain: the first filter with a reason wins; a known duplicate excuses the pair. */
export const applyFilters = (pairs: readonly Pair[], knownDuplicates: readonly string[] = []): Filtered => {
	const kept: Pair[] = [];
	const dropped: Dropped[] = [];
	for (const pair of pairs) {
		let hit: { filter: string; reason: string } | null = null;
		for (const filter of FILTERS) {
			const reason: string | null = filter.test(pair);
			if (reason) {
				hit = { filter: filter.name, reason };
				break;
			}
		}
		const known = hit === null ? knownTest(pair, knownDuplicates) : null;
		if (hit !== null) dropped.push({ app: pair.app, canon: pair.canon, filter: hit.filter, reason: hit.reason });
		else if (known !== null) dropped.push({ app: pair.app, canon: pair.canon, filter: "known-duplicate", reason: known });
		else kept.push(pair);
	}

	return { kept, dropped };
};

/** Everything the filter needs: the canon folders and the pairs the caller declared known. */
export interface FilterInput {
	readonly componentsFolder: readonly string[];
	readonly knownDuplicates: readonly string[];
}

/** The whole rejection step, after normalization and before the matchers: pairs, then the chain. */
export const filterOf = (corpus: Corpus, input: FilterInput): Filtered =>
	applyFilters(pairsOf(corpus, input.componentsFolder), input.knownDuplicates);
