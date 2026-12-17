"use strict";

import { DOM_WRAPPER_TAGS } from "@md-code/component-uniqueness/constants";
import { render } from "./react";
import type { DomNode } from "./candidate";

const HTML_TAGS = new Set([
	"html",
	"head",
	"body",
	"div",
	"span",
	"a",
	"p",
	"main",
	"section",
	"header",
	"footer",
	"nav",
	"aside",
	"article",
	"ul",
	"ol",
	"li",
	"table",
	"thead",
	"tbody",
	"tr",
	"td",
	"th",
	"form",
	"label",
	"input",
	"button",
	"select",
	"textarea",
	"img",
	"figure",
	"figcaption",
	"svg",
	"path",
	"circle",
	"rect",
	"g",
	"pre",
	"code",
	"strong",
	"em",
	"small",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"hr",
	"br",
	"i",
	"b",
	"u",
	"s",
	"sub",
	"sup",
	"blockquote",
	"details",
	"summary",
	"dialog",
	"canvas",
	"video",
	"audio",
	"source",
	"track",
	"map",
	"area",
	"dl",
	"dt",
	"dd",
	"fieldset",
	"legend",
	"data",
	"output",
	"progress",
	"meter",
	"time",
	"mark",
	"abbr",
	"ruby",
	"rt",
	"rp",
	"wbr",
	"bdi",
	"bdo",
	"template",
	"slot",
	"picture",
	"base",
	"link",
	"meta",
	"style",
	"title",
	"script",
	"noscript",
	"address",
	"hgroup",
	"search",
	"menu",
	"kbd",
	"samp",
	"var",
	"dfn",
	"cite",
	"q",
	"del",
	"ins",
	"caption",
	"col",
	"colgroup",
	"tfoot",
	"optgroup",
	"option",
	"datalist",
	"iframe",
	"embed",
	"object",
	"math",
]);

const INTERACTIVE_TAGS = new Set([
	"a",
	"area",
	"audio",
	"button",
	"details",
	"embed",
	"iframe",
	"input",
	"label",
	"optgroup",
	"option",
	"select",
	"summary",
	"textarea",
	"video",
]);
const NON_SEMANTIC_TAGS = new Set(["div", "span"]);
const SEMANTIC_CONTAINER_TAGS = new Set(["section", "header", "footer", "article", "aside", "nav"]);
const GENERIC_CONTAINER_TAGS = new Set([...NON_SEMANTIC_TAGS, ...SEMANTIC_CONTAINER_TAGS]);
const TAG_SYNONYMS = new Map([
	["b", "strong"],
	["strong", "b"],
	["i", "em"],
	["em", "i"],
]);

const tagAffinity = (a, b) => {
	const ta = String(a || "").toLowerCase();
	const tb = String(b || "").toLowerCase();
	if (ta === tb) return 1;
	if (TAG_SYNONYMS.get(ta) === tb) return 1;
	if (GENERIC_CONTAINER_TAGS.has(ta) && GENERIC_CONTAINER_TAGS.has(tb)) return 0.75;
	return 0;
};

const isPascalCase = (name) => /^[A-Z][A-Za-z0-9]*$/.test(name);

const isHtmlTag = (tag) => HTML_TAGS.has(String(tag || ""));

const styleObjectToCssText = (obj) => {
	const parts = [];
	for (const [k, v] of Object.entries(obj || {})) {
		if (Array.isArray(v)) parts.push(`${k}: ${v.join("; ")}`);
		else parts.push(`${k}: ${v}`);
	}
	return parts.join("; ");
};

/** The wrapper tags the renderer adds around children: not elements of their own. */
const isWrapper = (node: DomNode): boolean => DOM_WRAPPER_TAGS.includes(String(node.tag ?? ""));

/** The rendered tree flattened in document (pre-order) order — the structure the matcher aligns. */
const elementsOf = (tree: DomNode | null | undefined): Omit<DomNode, "children">[] => {
	const out: Omit<DomNode, "children">[] = [];
	const walk = (node: DomNode): void => {
		if (!isWrapper(node)) {
			const { children: _children, ...element } = node;
			out.push(element);
		}
		for (const child of node.children ?? []) walk(child);
	};
	if (tree) walk(tree);

	return out;
};

// The rendered tree keeps EVERY declaration jsdom resolved for an element — the
// style rules decide which properties they compare, so no filter may hide a
// family (typography, colours, interaction) before they see it.
const normalizeDom = (tree, opts, _label) => {
	const rendered = render(tree, opts);
	const domTree = rendered.available && rendered.tree ? rendered.tree : null;

	return { tree: domTree, available: rendered.available };
};

/** Every distinct class token written on an authored tree (the raw classes the page and the filter's blocking keys read). */
const rawClassTokens = (tree, out = new Set<string>()): Set<string> => {
	if (!tree) return out;
	if (typeof tree.className === "string") for (const token of tree.className.split(/\s+/)) if (token) out.add(token);
	for (const child of tree.children ?? []) rawClassTokens(child, out);

	return out;
};

export {
	HTML_TAGS,
	INTERACTIVE_TAGS,
	GENERIC_CONTAINER_TAGS,
	elementsOf,
	tagAffinity,
	isPascalCase,
	isHtmlTag,
	styleObjectToCssText,
	normalizeDom,
	rawClassTokens,
};
