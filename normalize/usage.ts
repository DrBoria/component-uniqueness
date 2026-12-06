"use strict";

// ── SHARED USAGE: the declarations both sides only USE ─────────────────────
//
// A component that renders an imported child gets that child EXPANDED into its
// own rendered tree. Two components that both render the same imported child
// therefore look alike, although neither declared anything twice. This module
// names the used declarations, finds the ones BOTH sides share, and produces a
// reduced record with every shared usage (and its whole subtree) removed — so
// the matchers compare only what each side actually declares.
//
// Nothing here scores, thresholds or decides: it is pure tree editing.

import { DOM_WRAPPER_TAGS } from "@md-code/component-uniqueness/constants";
import { normalizeFramework } from "@md-code/component-uniqueness/normalize/framework";
import { rawClassTokens } from "@md-code/component-uniqueness/playgrounds/framework";
import type { ComponentRecord, DomNode, TreeNode, UsageIdentity } from "@md-code/component-uniqueness/normalize/candidate";

/** The readable name of a used declaration, as the page and the sentence print it. */
const memberPathOf = (identity: UsageIdentity): string => (identity.member ? `.${identity.member}` : "");

/** The part of an identity two uses of the SAME declaration agree on (null for none). */
const usageKey = (identity: UsageIdentity | null | undefined): string | null => {
	if (!identity) return null;
	if (identity.kind === "package") return `package:${identity.spec}#${identity.exported}${memberPathOf(identity)}`;

	// A declaration written in a file and the same declaration imported elsewhere
	// are ONE declaration: the kind does not split the key.
	return `file:${identity.file}#${identity.name}${memberPathOf(identity)}`;
};

/** `Loader`, `Tooltip.Trigger`, `lodash#debounce` — what a reader sees. */
const usageLabel = (identity: UsageIdentity): string => {
	const name = identity.kind === "package" ? identity.exported : identity.name;

	return `${name}${memberPathOf(identity)}`;
};

/** Every distinct usage of an authored tree, in first-appearance order. */
const usagesOf = (tree: TreeNode | null | undefined): UsageIdentity[] => {
	const out: UsageIdentity[] = [];
	const seen = new Set<string>();
	const walk = (node: TreeNode): void => {
		const identity = node.usageOf ?? null;
		const key = usageKey(identity);
		if (identity && key !== null && !seen.has(key)) {
			seen.add(key);
			out.push(identity);
		}
		for (const child of node.children ?? []) walk(child);
	};
	if (tree) walk(tree);

	return out;
};

/** The declarations used by BOTH sides, one per identity key. */
const sharedUsages = (candidate: ComponentRecord, canon: ComponentRecord): UsageIdentity[] => {
	const left = candidate.usages ?? usagesOf(candidate.tree ?? null);
	const right = canon.usages ?? usagesOf(canon.tree ?? null);
	const rightKeys = new Set(right.map(usageKey).filter((key): key is string => key !== null));
	const seen = new Set<string>();
	const out: UsageIdentity[] = [];
	for (const identity of left) {
		const key = usageKey(identity);
		if (key === null || seen.has(key) || !rightKeys.has(key)) continue;
		seen.add(key);
		out.push(identity);
	}

	return out;
};

type UsageNode = { usageOf?: UsageIdentity | null; children?: UsageNode[]; tag?: string; attrs?: Record<string, unknown> };

/** A node that is not one of the renderer's wrapper tags. */
const isElement = (node: UsageNode): boolean => !DOM_WRAPPER_TAGS.includes(String(node.tag ?? ""));

/** True when anything comparable survives in the tree. */
const hasElement = (node: UsageNode | null | undefined): boolean => {
	if (!node) return false;

	return isElement(node) || (node.children ?? []).some(hasElement);
};

/** A copy of the tree with every node carrying one of `keys` (and its subtree) removed. */
const pruneNodes = <T extends UsageNode>(node: T | null | undefined, keys: ReadonlySet<string>): T | null => {
	if (!node) return null;
	const key = usageKey(node.usageOf ?? null);
	if (key !== null && keys.has(key)) return null;
	const children: T[] = [];
	for (const child of (node.children ?? []) as T[]) {
		const kept = pruneNodes(child, keys);
		if (kept) children.push(kept);
	}

	return { ...node, children };
};

/** The role/aria tokens of an authored tree, in the report's own spelling. */
const a11yTokensOf = (tree: TreeNode): string[] => {
	const out = new Set<string>();
	const walk = (node: TreeNode): void => {
		for (const [name, value] of Object.entries(node.attrs ?? {})) {
			if (name === "role" || name.startsWith("aria-")) {
				out.add(`${name}:${typeof value === "string" ? value : "true"}`);
			}
		}
		for (const child of node.children ?? []) walk(child);
	};
	walk(tree);

	return [...out].sort();
};

const emptyDom = (record: ComponentRecord): ComponentRecord["dom"] => ({ ...(record.dom ?? {}), tree: null });

/**
 * The record with the given identities removed from every view. A NEW record:
 * the corpus records are shared between pairs and are never mutated. `null` when
 * nothing comparable is left, which makes the pair no finding at all.
 */
const withoutUsageKeys = (record: ComponentRecord, keys: ReadonlySet<string>): ComponentRecord | null => {
	if (keys.size === 0) return record;
	const tree = pruneNodes(record.tree ?? null, keys);
	if (!tree || !hasElement(tree)) return null;
	const rawTree = pruneNodes(record.rawTree ?? null, keys) ?? tree;
	const domTree = record.dom?.tree ? (pruneNodes(record.dom.tree as UsageNode, keys) as DomNode | null) : null;

	return {
		...record,
		tree,
		rawTree,
		dom: record.dom?.tree ? { ...record.dom, tree: domTree } : emptyDom(record),
		framework: normalizeFramework(rawTree, record.name),
		a11y: a11yTokensOf(tree),
		rawClasses: [...(rawClassTokens(rawTree) as Set<string>)],
		usages: usagesOf(tree),
	};
};

/** The same reduction, addressed by identity rather than by key. */
const withoutUsages = (record: ComponentRecord, identities: readonly UsageIdentity[]): ComponentRecord | null => {
	const keys = new Set<string>();
	for (const identity of identities) {
		const key = usageKey(identity);
		if (key !== null) keys.add(key);
	}

	return withoutUsageKeys(record, keys);
};

export { sharedUsages, usageKey, usageLabel, usagesOf, withoutUsageKeys, withoutUsages };
