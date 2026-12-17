"use strict";

// THE RECORD every matcher reads: the parsed component plus the three views the
// normalizers add — the rendered DOM, the framework profile and the raw class
// tokens. The shapes are structural: the parser produces plain objects, and a
// matcher only ever reads the fields named here.

import { announcementsOf } from "./a11y";
import type { Announcement } from "./a11y";
import { elementsOf, normalizeDom, rawClassTokens } from "./dom";
import { handlersOf } from "./react";
import { normalizeFramework } from "./framework";
import { usagesOf } from "./usage";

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
	/** The chain of names through which this node was reached (the parser's ribbon anchor). */
	via?: string[];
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

/** One handler the author wrote: its attribute, the rule it feeds, its element. */
interface AuthoredHandler {
	readonly attribute: string;
	readonly rule: string;
	readonly element: number;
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
	name: string;
	line: number;
	endLine?: number;
	canonical?: boolean;
	partial?: boolean;
	/** The rendered elements the structure matcher aligns (flattened DOM, wrappers removed). */
	structure?: DomNode[];
	/** The authored handlers, one per on* attribute, in document order (behavior matcher). */
	behavior?: AuthoredHandler[];
	tree?: TreeNode | null;
	rawTree?: TreeNode | null;
	dom?: { tree?: DomNode | null; available?: boolean };
	framework?: FrameworkProfile;
	rawClasses?: string[];
	declProps?: string[];
	/** What a screen reader announces, in document order (the a11y matcher's list). */
	a11y?: Announcement[];
	resolvedFrom?: unknown;
	/** Every distinct declaration this component uses, in first-appearance order. */
	usages?: UsageIdentity[];
}

const buildCandidate = (comp: ComponentRecord, config: unknown): ComponentRecord => {
	const dom = normalizeDom(comp.tree ?? null, config, comp.name);

	return {
		...comp,
		dom,
		structure: elementsOf(dom.tree),
		behavior: handlersOf(comp.rawTree || comp.tree || null),
		a11y: announcementsOf(comp.tree ?? null),
		framework: normalizeFramework(comp.rawTree || comp.tree || null, comp.name),
		rawClasses: [...(rawClassTokens(comp.rawTree || comp.tree || null) as Set<string>)],
		usages: usagesOf(comp.tree ?? null),
	};
};

export { buildCandidate };
export type { AuthoredHandler, ComponentRecord, DomNode, FrameworkProfile, TreeNode, Usage, UsageIdentity };
