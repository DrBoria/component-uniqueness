"use strict";

// ── THE ANNOUNCEMENT LIST: what a screen reader reads, built from the tree ──
//
// An element's role is its explicit `role` or the IMPLICIT role of its tag; its
// name is aria-label, aria-labelledby, alt, title or the text it wraps; its
// states are the ARIA state attributes plus `disabled`, one entry each. Silent
// nodes (aria-hidden, role=presentation/none) announce nothing themselves, but
// their children still do. An element that announces nothing is not an item.

import { A11Y_IMPLICIT_ROLE as IMPLICIT_ROLE, A11Y_INPUT_ROLE as INPUT_ROLE, A11Y_NAME_FROM_CONTENT, A11Y_STATE_ATTRS as STATE_ATTRS, DOM_WRAPPER_TAGS } from "@md-code/component-uniqueness/constants";
import type { TreeNode } from "./candidate";

/** One announced element: role, name and each state attribute, separately. */
interface Announcement {
	readonly role: string;
	readonly name: string;
	readonly states: readonly { readonly name: string; readonly value: string }[];
	readonly tag: string;
}


const attr = (node: TreeNode, key: string): unknown => node.attrs?.[key];

const text = (value: unknown): string =>
	String(value ?? "")
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();

const tagOf = (node: TreeNode): string => String(node.tag ?? "").toLowerCase();

const ownText = (node: TreeNode): string =>
	(node.children ?? [])
		.filter((child) => child.tag === "text")
		.map((child) => text(child.text))
		.filter(Boolean)
		.join(" ");

// The text a name-from-content element announces: every text node under it, in
// document order. A `li` wrapping `div`/`span` names itself by that text just as
// a `li` wrapping the text directly does.
const subtreeText = (node: TreeNode): string =>
	(node.children ?? [])
		.map((child) => (child.tag === "text" ? text(child.text) : subtreeText(child)))
		.filter(Boolean)
		.join(" ");

// A button-type `input` takes its name from `value`, never from content.
const inputValueOf = (node: TreeNode): string => {
	if (tagOf(node) !== "input") return "";
	const type = text(attr(node, "type"));

	return type === "button" || type === "submit" || type === "reset" ? text(attr(node, "value")) : "";
};

const roleOf = (node: TreeNode): string => {
	const explicit = attr(node, "role");
	if (explicit !== undefined && explicit !== null && explicit !== "") return text(explicit);
	const tag = tagOf(node);
	if (tag === "input") return INPUT_ROLE[text(attr(node, "type")) || "text"] ?? "textbox";
	if (tag === "a") return attr(node, "href") !== undefined ? "link" : "";

	return IMPLICIT_ROLE[tag] ?? "";
};

const nameOf = (node: TreeNode, byId: ReadonlyMap<string, TreeNode>): string => {
	const label = attr(node, "aria-label");
	if (label !== undefined && label !== null && label !== "") return text(label);
	const labelledBy = attr(node, "aria-labelledby");
	if (labelledBy !== undefined && labelledBy !== null && labelledBy !== "") {
		const parts = String(labelledBy)
			.split(/\s+/)
			.filter(Boolean)
			.map((id) => byId.get(id))
			.filter((target): target is TreeNode => target !== undefined)
			.map((target) => ownText(target) || nameOf(target, byId))
			.filter(Boolean);
		if (parts.length > 0) return parts.join(" ");
	}
	const alt = attr(node, "alt");
	if (alt !== undefined && alt !== null && alt !== "") return text(alt);
	const value = inputValueOf(node);
	if (value) return value;
	const title = attr(node, "title");
	if (title !== undefined && title !== null && title !== "") return text(title);
	if (!A11Y_NAME_FROM_CONTENT.includes(tagOf(node))) return "";

	return subtreeText(node);
};

const statesOf = (node: TreeNode): { name: string; value: string }[] => {
	const out: { name: string; value: string }[] = [];
	for (const name of STATE_ATTRS) {
		const value = attr(node, name);
		if (value === undefined || value === null || value === false) continue;
		out.push({ name, value: text(value) || "true" });
	}
	const disabled = attr(node, "disabled");
	if (disabled === true || disabled === "true" || disabled === "") out.push({ name: "disabled", value: "true" });

	return out.sort((left, right) => left.name.localeCompare(right.name));
};

const isSilent = (node: TreeNode): boolean => {
	const hidden = attr(node, "aria-hidden");
	const role = text(attr(node, "role"));

	return hidden === true || hidden === "true" || role === "presentation" || role === "none";
};

/** The announced entries of one tree, in document order. */
const announcementsOf = (tree: TreeNode | null | undefined): Announcement[] => {
	const out: Announcement[] = [];
	if (!tree) return out;
	const byId = new Map<string, TreeNode>();
	const index = (node: TreeNode): void => {
		const id = attr(node, "id");
		if (id !== undefined && id !== null) byId.set(String(id), node);
		for (const child of node.children ?? []) index(child);
	};
	index(tree);
	const walk = (node: TreeNode): void => {
		if (DOM_WRAPPER_TAGS.includes(String(node.tag ?? ""))) {
			for (const child of node.children ?? []) walk(child);
			return;
		}
		if (node.tag === "text") return;
		if (!isSilent(node)) {
			const role = roleOf(node);
			const name = nameOf(node, byId);
			const states = statesOf(node);
			if (role || name || states.length > 0) out.push({ role, name, states, tag: tagOf(node) });
		}
		for (const child of node.children ?? []) walk(child);
	};
	walk(tree);

	return out;
};

export { announcementsOf };
export type { Announcement };
