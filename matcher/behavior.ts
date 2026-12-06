"use strict";

// ── BEHAVIOR: the AUTHORED handlers, and the interactivity of the tags ──────
//
// Two different facts, never merged: which handlers the author wrote (one
// observation per handler, weighed by its own rule) and what the rendered tag
// IS (a `<button>` announces interactivity by itself). "Renders a button" is not
// "wires an onClick" — the old model inferred a click from the tag and could not
// tell them apart.

import type { Observation } from "@md-code/utils/evidence/scoring";

import { CATEGORY, DOM_WRAPPER_TAGS, EVIDENCE_STATE, RULE } from "@md-code/component-uniqueness/constants";
import { handlerRuleOf } from "@md-code/component-uniqueness/config/defaults";
import { INTERACTIVE_TAGS } from "@md-code/component-uniqueness/normalize/dom";
import { alignmentOf } from "@md-code/component-uniqueness/matcher/structure";
import type { ComponentRecord, DomNode, TreeNode } from "@md-code/component-uniqueness/normalize/candidate";

/** One handler the author wrote: its attribute, the rule it feeds, its element. */
interface AuthoredHandler {
	readonly attribute: string;
	readonly rule: string;
	readonly element: number;
}

const HANDLER_RE = /^on[a-zA-Z]/;

/** The authored tree flattened the same way the rendered one is, handlers kept. */
const handlersOf = (tree: TreeNode | null | undefined): AuthoredHandler[] => {
	const out: AuthoredHandler[] = [];
	let element = -1;
	const walk = (node: TreeNode): void => {
		if (!DOM_WRAPPER_TAGS.includes(String(node.tag ?? ""))) element += 1;
		const own = element;
		for (const attribute of Object.keys(node.attrs ?? {})) {
			if (!HANDLER_RE.test(attribute)) continue;
			out.push({ attribute, rule: handlerRuleOf(attribute).rule, element: own });
		}
		for (const child of node.children ?? []) walk(child);
	};
	if (tree) walk(tree);

	return out;
};

const byRule = (handlers: readonly AuthoredHandler[]): Map<string, AuthoredHandler[]> => {
	const grouped = new Map<string, AuthoredHandler[]>();
	for (const handler of handlers) grouped.set(handler.rule, [...(grouped.get(handler.rule) ?? []), handler]);

	return grouped;
};

const state = (matched: boolean): Observation["state"] => (matched ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch);

/** One observation per authored handler, paired by event name. */
const handlerObservations = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const left = byRule(handlersOf(candidate.rawTree ?? candidate.tree ?? null));
	const right = byRule(handlersOf(canon.rawTree ?? canon.tree ?? null));
	const rules = [...new Set([...left.keys(), ...right.keys()])].sort();
	const out: Observation[] = [];
	for (const rule of rules) {
		const a = left.get(rule) ?? [];
		const b = right.get(rule) ?? [];
		const shared = Math.min(a.length, b.length);
		for (let index = 0; index < a.length; index += 1) {
			const key = `element:${a[index].element}`;
			if (index < shared) out.push({ category: CATEGORY.Behavior, rule, state: state(true), x: 1, correlationKey: key });
			else out.push({ category: CATEGORY.Behavior, rule, state: state(false), x: 0, correlationKey: key });
		}
		for (let index = shared; index < b.length; index += 1) {
			out.push({ category: CATEGORY.Behavior, rule, state: state(false), x: 0, correlationKey: `element:${b[index].element}` });
		}
	}

	return out;
};

const interactive = (node: DomNode): boolean => INTERACTIVE_TAGS.has(String(node.tag ?? "").toLowerCase());

/** One observation per paired element that is interactive on at least one side. */
const interactiveObservations = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] =>
	alignmentOf(candidate, canon).pairs.flatMap((pair): Observation[] => {
		const a = interactive(pair.left);
		const b = interactive(pair.right);
		if (!a && !b) return [];

		return [
			{
				category: CATEGORY.Behavior,
				rule: RULE.InteractiveTag,
				state: state(a && b),
				x: a && b ? 1 : 0,
				correlationKey: `element:${pair.index}`,
			},
		];
	});

/** Every authored handler, plus the interactivity of the rendered tags. */
const matchBehavior = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => [
	...handlerObservations(candidate, canon),
	...interactiveObservations(candidate, canon),
];

export { matchBehavior };
