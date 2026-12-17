"use strict";

import { INTERACTIVE_TAGS, isPascalCase } from "./dom";
import type { FrameworkProfile } from "./candidate";

const EVENT_PREFIX = /^(on|ng|v-on:|@)/;

const isEventName = (name) => EVENT_PREFIX.test(String(name || ""));

const eventNameOf = (name) => {
	const raw = String(name || "");
	if (raw.startsWith("on")) return raw.slice(2).toLowerCase();
	if (raw.startsWith("ng")) return raw.slice(2).toLowerCase();
	if (raw.startsWith("v-on:")) return raw.slice(5).toLowerCase();
	if (raw.startsWith("@")) return raw.slice(1).toLowerCase();
	return raw.toLowerCase();
};

const walk = (tree, visit) => {
	if (!tree) return;
	visit(tree);
	for (const child of tree.children || []) walk(child, visit);
};

const propsOf = (tree): string[] => {
	const out = new Set<string>();
	walk(tree, (node) => {
		for (const name of Object.keys(node.attrs || {})) {
			if (isEventName(name)) continue;
			out.add(name);
		}
	});
	return [...out].sort();
};

const eventsOf = (tree): string[] => {
	const out = new Set<string>();
	walk(tree, (node) => {
		if (INTERACTIVE_TAGS.has(node.tag)) out.add("click");
		for (const name of Object.keys(node.attrs || {})) {
			if (isEventName(name)) out.add(eventNameOf(name));
		}
	});
	return [...out].sort();
};

const namesOf = (tree): string[] => {
	const out: string[] = [];
	walk(tree, (node) => {
		if (node.tag && isPascalCase(node.tag)) out.push(node.tag);
	});
	return out;
};

// Every COMPONENT usage in the tree: the name it was written as, the props
// PASSED to it (non-event attributes), and the source line. This is the material
// the framework signal compares — usage against usage, never accepted params.
const usagesOf = (tree) => {
	const out = [];
	walk(tree, (node) => {
		if (!node.component) return;
		out.push({
			name: node.component,
			props: [...(node.passedProps || [])].sort(),
			line: node.line ?? null,
		});
	});
	return out;
};

const normalizeFramework = (tree, _label): FrameworkProfile => {
	const profile = {
		props: propsOf(tree),
		events: eventsOf(tree),
		names: namesOf(tree),
		usages: usagesOf(tree),
		open: !!(tree && tree.spread),
	};
	return profile;
};

export { normalizeFramework, propsOf, eventsOf, namesOf, usagesOf, isEventName, eventNameOf };
