"use strict";

// packages/component-uniqueness/matcher/framework.ts — the FRAMEWORK category
// (§5, "Example 1", step 2: 2 framework matches — component_ref and component_props).
//
// What is compared: the React components referenced by the two components, and
// their props:
//
//   component_ref   the components that appear in JSX on both sides:
//                   <Badge tone="muted" count={2} /> → a component reference
//   component_props the props of those components: `tone` with the same string
//                   → match; a different value → mismatch; absent on both sides
//                   → unavailable (no observation)
//
// The correlation key names the fact: `comp:<name>` for the ref, `prop:<comp>:<prop>`
// for the prop value. §5 gives idx 0/1 pattern for repeating props (like cursor:pointer
// twice), but here it is single observation per prop.
//
// The React JSX nodes come from the markup codec (`reactHtmlToCanonicalTree`) and include
// `attributes` per tag. We read `tag` (JSX element name) and `attributes` (CanonicalHtmlAttr).
// Uppercase tags (like `Badge`) are components; lowercase tags (like `section`) are primitives
// belonging to the structure category.

import type { Observation } from "@md-code/utils/evidence/scoring";
import { observed, placeOf } from "@md-code/utils/evidence/scoring";
import type { OriginSpan } from "@md-code/utils/normalize";
import type { CanonicalHtmlAttr } from "@md-code/utils/normalize/markup/react-html";

const CATEGORY = "framework";
const RULE_REF = "component_ref";
const RULE_PROPS = "component_props";

/** A JSX element as the markup codec saw it: tag and its attributes. */
interface JsxComponent {
	readonly tag: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly origin?: OriginSpan;
}

interface FrameworkNode {
	readonly tag: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly component?: string | null;
	readonly via?: readonly string[];
	readonly reference?: boolean;
	readonly origin?: OriginSpan;
}

/**
 * The components the record itself references: a component usage node carries
 * `component` (the name written in the root JSX); nodes expanded from another
 * component body (non-empty `via`) are not the record's own references.
 */
const collectComponents = (
	forms: readonly { readonly nodes: readonly FrameworkNode[] }[],
): readonly JsxComponent[] =>
	forms.flatMap((form) =>
		form.nodes.flatMap((node) => {
			if ((node.via?.length ?? 0) > 0) return [];
			const name = node.component ?? (/^[A-Z]/.test(node.tag) ? node.tag : null);
				return name === null ? [] : [{ tag: name, attributes: node.attributes, origin: node.origin }];
		}),
	);

/**
 * One observation per component-referenced fact:
 * - the ref itself (same name on both sides → matched),
 * - each prop of that ref (prop:value comparison).
 */
const matchFramework = (
	leftForms: readonly { readonly nodes: readonly FrameworkNode[] }[],
	rightForms: readonly { readonly nodes: readonly FrameworkNode[] }[],
): readonly Observation[] => {
	const leftComponents = collectComponents(leftForms);
	const rightComponents = collectComponents(rightForms);
	const out: Observation[] = [];

	// Pair components by tag name, in order: one pair per paired occurrence.
	const leftByTag = new Map<string, JsxComponent[]>();
	for (const comp of leftComponents) {
		const list = leftByTag.get(comp.tag) ?? [];
		list.push(comp);
		leftByTag.set(comp.tag, list);
	}
	// Compare the props of one paired component in the order the source wrote them:
	// the value the source wrote (§5, Example 1: `tone="muted"` and `count={2}`
	// compare by value — the literal `muted` and the expression `{2}` are the values
	// of the source). Each prop observation is emitted immediately after its
	// component observation, so the canonical observation order — the one the
	// report, the CLI and the Decision Maker all read — keeps a component and its
	// props together.
	const pushProps = (leftComp: JsxComponent, rightComp: JsxComponent): void => {
		const leftAttrs = new Map(leftComp.attributes.map((attr) => [attr.name, attr.value]));
		for (const rightAttr of rightComp.attributes) {
			const propKey = rightAttr.name;
			const leftValue = leftAttrs.get(rightAttr.name);
			const rightValue = rightAttr.value;

			// Only an attribute with a written value compares; a bare `disabled`
			// (no value) is absent, not a fact.
			if (leftValue === null || leftValue === undefined || rightValue === null) {
				continue;
			}

			if (leftValue === rightValue) {
				out.push(observed(CATEGORY, RULE_PROPS, "match", 1, propKey, { a: placeOf(leftComp.origin), b: placeOf(rightComp.origin) }));
			} else {
				out.push(observed(CATEGORY, RULE_PROPS, "mismatch", 0, propKey, { b: placeOf(rightComp.origin) }));
			}
		}
	};

	const leftMatched = new Map<string, number>();
	const matchedRight = new Set<JsxComponent>();
	for (const rightComp of rightComponents) {
		const list = leftByTag.get(rightComp.tag);
		const count = leftMatched.get(rightComp.tag) ?? 0;
		if (list === undefined || count >= list.length) continue;
		const leftComp = list[count]!;
		leftMatched.set(rightComp.tag, count + 1);
		matchedRight.add(rightComp);
		out.push(observed(CATEGORY, RULE_REF, "match", 1, rightComp.tag, { a: placeOf(leftComp.origin), b: placeOf(rightComp.origin) }));
		pushProps(leftComp, rightComp);
	}

	// Unpaired left: one mismatch per occurrence, placed on the component's line.
	for (const [tag, list] of leftByTag) {
		const seen = leftMatched.get(tag) ?? 0;
		for (let i = seen; i < list.length; i += 1) {
			out.push(observed(CATEGORY, RULE_REF, "mismatch", 0, tag, { a: placeOf(list[i]!.origin) }));
		}
	}
	// Unpaired right: one mismatch per occurrence, placed on the component's line.
	for (const rightComp of rightComponents) {
		if (matchedRight.has(rightComp)) continue;
		out.push(observed(CATEGORY, RULE_REF, "mismatch", 0, rightComp.tag, { b: placeOf(rightComp.origin) }));
	}

	return out;
};

export { matchFramework };
