"use strict";

// packages/component-uniqueness/matcher/behavior.ts — the BEHAVIOR category
// (§5, "Example 1", step 2: 3 behavior matches).
//
// What is compared: behavioral props (event handlers) and dynamic prop bindings.
//
//   event_handler    onClick, onMouseEnter, etc.: a handler attribute means the
//                    same behavior if its text (the function name or arrow body)
//                    is similar; absent → unavailable
//   prop_binding     a JSX expression binding (like `count={2}`, `tone="muted"`):
//                    the prop name and value; same name+value → match; different
//                    → mismatch; absent → unavailable
//
// Event handlers: attributes starting with `on` (onClick, onMouseEnter, …).
// Prop bindings: non-event props with a value that may be an expression.
//
// The correlation key: `event:<handlername>`, `prop:<propname>`.

import type { Observation } from "@md-code/utils/evidence/scoring";
import { observed, placeOf } from "@md-code/utils/evidence/scoring";
import type { OriginSpan } from "@md-code/utils/normalize";
import type { CanonicalHtmlAttr } from "@md-code/utils/normalize/markup/react-html";

const CATEGORY = "behavior";
const RULE_EVENT_HANDLER = "event_handler";
const RULE_PROP_BINDING = "prop_binding";

/** Event handler names: attributes starting with "on". */
const isEventHandler = (attrName: string): boolean => attrName.startsWith("on");

/** One behavioral fact: its attribute, the readable value, and the span of the
 * owning element's tag (§5.0). An attribute carries no span of its own, the fact
 * anchors to the element that wrote it. */
interface BehaviorFact {
	readonly name: string;
	readonly read?: string | null;
	readonly origin?: OriginSpan;
}

/** Collect event handlers and dynamic prop bindings. */
interface BehaviorNode {
	readonly tag: string;
	readonly attributes: readonly CanonicalHtmlAttr[];
	readonly via?: readonly string[];
	readonly origin?: OriginSpan;
}

const collectBehaviorFacts = (
	forms: readonly { readonly nodes: readonly BehaviorNode[] }[],
): readonly { eventHandlers: readonly BehaviorFact[]; propBindings: readonly BehaviorFact[] }[] => {
	const out: { eventHandlers: BehaviorFact[]; propBindings: BehaviorFact[] }[] = [];

	for (const form of forms) {
		const eventHandlers: BehaviorFact[] = [];
		const propBindings: BehaviorFact[] = [];

		for (const node of form.nodes) {
			if ((node.via?.length ?? 0) > 0) continue; // behavior is what the record itself wrote
			for (const attr of node.attributes) {
				if (isEventHandler(attr.name)) {
					eventHandlers.push({ name: attr.name, read: attr.read, origin: node.origin });
				} else if (attr.read !== null && attr.read !== undefined) {
					propBindings.push({ name: attr.name, read: attr.read, origin: node.origin });
				}
			}
		}

		out.push({ eventHandlers, propBindings });
	}

	return out;
};

/** The behavior comparison: one observation per event handler / dynamic prop. */
const matchBehavior = (
	leftForms: readonly { readonly nodes: readonly BehaviorNode[] }[],
	rightForms: readonly { readonly nodes: readonly BehaviorNode[] }[],
): readonly Observation[] => {
	const leftFacts = collectBehaviorFacts(leftForms);
	const rightFacts = collectBehaviorFacts(rightForms);
	const out: Observation[] = [];

	// Merge all left/right facts into maps keyed by attribute name.
	const leftEvents = new Map<string, BehaviorFact>();
	const leftProps = new Map<string, BehaviorFact>();
	for (const fact of leftFacts) {
		for (const ev of fact.eventHandlers) leftEvents.set(ev.name, ev);
		for (const pb of fact.propBindings) leftProps.set(pb.name, pb);
	}
	const rightEvents = new Map<string, BehaviorFact>();
	const rightProps = new Map<string, BehaviorFact>();
	for (const fact of rightFacts) {
		for (const ev of fact.eventHandlers) rightEvents.set(ev.name, ev);
		for (const pb of fact.propBindings) rightProps.set(pb.name, pb);
	}

	// Compare event handlers present on both sides.
	let anyEvent = false;
	for (const name of leftEvents.keys()) {
		const rightEvent = rightEvents.get(name);
		if (rightEvent !== undefined) {
			anyEvent = true;
			const leftFact = leftEvents.get(name)!;
			const leftRead = leftFact.read;
			const rightRead = rightEvent.read;
			if (leftRead === null || rightRead === null) {
				out.push(observed(CATEGORY, RULE_EVENT_HANDLER, "unavailable", 0, name));
			} else {
				out.push(observed(CATEGORY, RULE_EVENT_HANDLER, "match", 1, name, { a: placeOf(leftFact.origin), b: placeOf(rightEvent.origin) }));
			}
		}
	}
	if (!anyEvent) {
		out.push(observed(CATEGORY, RULE_EVENT_HANDLER, "unavailable", 0, "event"));
	}

	// Compare prop bindings present on both sides.
	let anyProp = false;
	for (const name of leftProps.keys()) {
		const rightProp = rightProps.get(name);
		if (rightProp !== undefined) {
			anyProp = true;
			const leftFact = leftProps.get(name)!;
			const leftRead = leftFact.read;
			const rightRead = rightProp.read;
			if (leftRead === null || rightRead === null) {
				out.push(observed(CATEGORY, RULE_PROP_BINDING, "unavailable", 0, name));
			} else if (leftRead === rightRead) {
				out.push(observed(CATEGORY, RULE_PROP_BINDING, "match", 1, name, { a: placeOf(leftFact.origin), b: placeOf(rightProp.origin) }));
			} else {
				out.push(observed(CATEGORY, RULE_PROP_BINDING, "mismatch", 0, name, { a: placeOf(leftFact.origin), b: placeOf(rightProp.origin) }));
			}
		}
	}
	if (!anyProp) {
		out.push(observed(CATEGORY, RULE_PROP_BINDING, "unavailable", 0, "prop"));
	}

	return out;
};

export { matchBehavior };
