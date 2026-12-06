"use strict";

// THE RECORD every matcher reads: the parsed component plus the three views the
// normalizers add — the rendered DOM, the framework profile and the raw class
// tokens. The shapes are structural: the parser produces plain objects, and a
// matcher only ever reads the fields named here.

import { normalizeDom } from "./dom";
import { normalizeFramework } from "./framework";
import { usagesOf } from "./usage";
import { rawClassTokens } from "@md-code/component-uniqueness/playgrounds/framework";

/**
 * WHICH declaration a component tag stands for: the imported declaration it
 * resolves to, or a declaration written in the same file. Two tags whose
 * identities share a `usageKey` are two uses of ONE declaration.
 */
type UsageIdentity =
	| { readonly kind: "workspace"; readonly file: string; readonly name: string; readonly member: string | null }
	| { readonly kind: "package"; readonly spec: string; readonly exported: string; readonly member: string | null }
	| { readonly kind: "local"; readonly file: string; readonly name: string; readonly member: string | null };

/** One authored JSX node (the parser's own tree, before rendering). */
interface TreeNode {
	tag?: string;
	text?: string;
	attrs?: Record<string, unknown>;
	className?: string | null;
	style?: Record<string, string | string[]> | null;
	children?: TreeNode[];
	component?: string | null;
	passedProps?: string[];
	line?: number | null;
	spread?: boolean;
	/** Which declaration produced this node when it came from another module. */
	usageOf?: UsageIdentity | null;
}

/** One rendered element, as jsdom resolved it. */
interface DomNode {
	tag?: string;
	css?: Record<string, string>;
	text?: string;
	interactive?: boolean;
	children?: DomNode[];
	/** The same identity the authored node carried, for the page's lanes. */
	usageOf?: UsageIdentity | null;
}

/** One child-component usage: the name written, the non-event props, the line. */
interface Usage {
	name: string;
	props: string[];
	line?: number | null;
}

/** What the framework normalizer extracts from the authored tree. */
interface FrameworkProfile {
	props: string[];
	events: string[];
	names: string[];
	usages: Usage[];
	open: boolean;
}

/** The parsed component WITH its normalized views: what the matchers compare. */
interface ComponentRecord {
	id?: string;
	name: string;
	path: string;
	sourceFile?: string;
	line: number;
	endLine?: number;
	canonical?: boolean;
	partial?: boolean;
	tree?: TreeNode | null;
	rawTree?: TreeNode | null;
	dom?: { tree?: DomNode | null; available?: boolean };
	framework?: FrameworkProfile;
	rawClasses?: string[];
	declProps?: string[];
	a11y?: string[];
	resolvedFrom?: unknown;
	usesCanonical?: string[];
	/** Every distinct declaration this component uses, in first-appearance order. */
	usages?: UsageIdentity[];
}

const buildCandidate = (comp: ComponentRecord, config: unknown): ComponentRecord => ({
	...comp,
	dom: normalizeDom(comp.tree ?? null, config, comp.name),
	framework: normalizeFramework(comp.rawTree || comp.tree || null, comp.name),
	rawClasses: [...(rawClassTokens(comp.rawTree || comp.tree || null) as Set<string>)],
	usages: usagesOf(comp.tree ?? null),
});

export { buildCandidate };
export type { ComponentRecord, DomNode, FrameworkProfile, TreeNode, Usage, UsageIdentity };
