"use strict";

// packages/component-uniqueness/report/snapshot.ts — THE SNAPSHOT: what the
// component BUILDS, and what a screen reader announces.
//
// The markup tree of a record (`CuRecordForm.markup`, the nested projection the
// tap keeps beside the flat node list) is flattened into the two row lists the
// five-column snapshot board draws:
//
//   • the html rows — the real native HTML tag the framework renders, indented
//     by depth, with the component the reader wrote (`codeName`) so the reader
//     sees `<div>  ← AlertDialogHeader`; a component open in the tree expands
//     into its HTML, a reference node that has no body is transparent here;
//   • the screen-reader rows — only what assistive technology announces for a
//     REAL node: a role, an accessible name, a state, a test id. A `div` with
//     no role and no name is silent.
//
// Every row carries the CODE LINE the codec reported for its node (the usage
// line in the file shown in the code column), the SPAN of the written element
// (`codeFrom`/`codeTo`, the codec's own origin) and the resolved declarations
// attached to that node (styled block, Tailwind className, expanded component
// declarations). The board paints the span as it is and never searches the
// line for a name.

import type { ReportPair } from "@md-code/sections/report";
import type { CanonicalCssDecl } from "@md-code/utils/normalize";
import type { CanonicalHtmlAttr } from "@md-code/utils/normalize/markup";

import type { CuMarkupNode, CuRecordForm } from "@md-code/component-uniqueness/normalize/tap";

/** The two row lists a pair carries beside its source (`ReportPair.snapshots`). */
type ReportSnapshot = NonNullable<NonNullable<ReportPair["snapshots"]>["left"]>;
type ReportSnapshotRow = ReportSnapshot["html"] extends readonly (infer Row)[] | undefined ? Row : never;

const isComponentTag = (tag: string): boolean => {
	const first = tag.charAt(0);
	return first.length > 0 && first === first.toUpperCase() && first !== first.toLowerCase();
};

const isReference = (node: CuMarkupNode): boolean => node.reference === true || isComponentTag(node.tag) || node.tag.includes(".");

/** One codec attribute rendered for a reader: a string literal loses its outer
 * quotes, a JSX expression keeps its braces, a bare attribute is empty. */
const displayOf = (attr: CanonicalHtmlAttr): string => {
	if (attr.value === null) return "";
	const trimmed = attr.value.trim();
	if (trimmed.length >= 2 && (trimmed.startsWith('"') || trimmed.startsWith("'"))) {
		const quote = trimmed[0];
		if (trimmed.endsWith(quote)) return trimmed.slice(1, -1);
	}
	return attr.value;
};

const attributesOf = (node: CuMarkupNode): Readonly<Record<string, string>> =>
	Object.fromEntries(node.attributes.map((attr: CanonicalHtmlAttr) => [attr.name, displayOf(attr)]));

/** The accessible name a screen reader announces for one real node: an explicit
 * aria-label, the text it wraps, or the alt/title/value fallback. Empty = silent. */
const accessibleNameOf = (node: CuMarkupNode): string | null => {
	const attrs = attributesOf(node);
	const ariaLabel = attrs["aria-label"];
	if (ariaLabel) return ariaLabel;
	const labelledBy = attrs["aria-labelledby"];
	if (labelledBy) return `labelled by ${labelledBy}`;
	if (attrs.alt) return attrs.alt;
	if (attrs.title) return attrs.title;
	if (attrs.value && node.tag.toLowerCase() === "input") return attrs.value;
	const text = (node.text ?? "").trim();
	return text.length > 0 ? text : null;
};

/** The boolean HTML attributes a screen reader reports when present and true. */
const STATE_ATTRIBUTES: readonly string[] = ["disabled", "checked", "selected", "required", "readOnly", "open"];

/** The ARIA states a screen reader reports (expanded / checked / disabled / …). */
const statesOf = (node: CuMarkupNode): readonly string[] => {
	const out: string[] = [];
	for (const attr of node.attributes) {
		if (!attr.name.startsWith("aria-")) continue;
		const shown = attr.value === null ? "true" : String(attr.value);
		out.push(`${attr.name}=${shown}`);
	}
	for (const name of STATE_ATTRIBUTES) {
		const attr = node.attributes.find((entry) => entry.name === name);
		if (attr === undefined) continue;
		if (attr.value === null) {
			out.push(name);
			continue;
		}
		const raw = String(attr.value);
		const plain = displayOf(attr).trim();
		if (plain === "false" || plain === "{false}") continue;
		const truthy = plain === "true" || plain === "{true}" || plain === name || /^\{[^{}]+\}$/.test(plain);
		if (truthy) out.push(`${name}=${raw}`);
	}
	return out;
};

/** The implicit role of an HTML tag, when it has one a screen reader announces. */
const IMPLICIT_ROLE: Readonly<Record<string, string>> = {
	button: "button",
	a: "link",
	input: "textbox",
	select: "combobox",
	textarea: "textbox",
	img: "img",
	nav: "navigation",
	main: "main",
	header: "banner",
	footer: "contentinfo",
	aside: "complementary",
	form: "form",
	fieldset: "group",
	label: "label",
	h1: "heading",
	h2: "heading",
	h3: "heading",
	h4: "heading",
	h5: "heading",
	h6: "heading",
	ul: "list",
	ol: "list",
	li: "listitem",
	table: "table",
	dialog: "dialog",
};

const roleOf = (node: CuMarkupNode): string | null => {
	const explicit = attributesOf(node).role;
	if (explicit) return explicit;
	const tag = node.tag.toLowerCase();
	if (isReference(node)) return null;
	if (tag === "input") {
		const type = (attributesOf(node).type ?? "text").toLowerCase();
		if (type === "checkbox") return "checkbox";
		if (type === "radio") return "radio";
		if (type === "range") return "slider";
		if (type === "search") return "searchbox";
		return "textbox";
	}
	return IMPLICIT_ROLE[tag] ?? null;
};

/** The resolved declarations of one node, as a property → value map. */
const cssOfNode = (node: CuMarkupNode): Record<string, string> => {
	const css: Record<string, string> = {};
	const decls: readonly CanonicalCssDecl[] = node.decls ?? [];
	for (const decl of decls) {
		if (decl.elementPath !== "" && !/^[A-Za-z][A-Za-z0-9-]*$/.test(decl.elementPath)) continue;
		css[decl.prop] = decl.rawText;
	}
	return css;
};

interface SnapshotEntry {
	readonly node: CuMarkupNode;
	readonly depth: number;
	readonly css: Record<string, string>;
}

/** One snapshot of a record: the html rows and the screen-reader rows, each
 * addressed by a stable id and pointing at the code line that produced it. */
const snapshotOf = (form: CuRecordForm | null): ReportSnapshot | null => {
	if (form === null || form.markup.length === 0) return null;
	const entries: SnapshotEntry[] = [];

	const collect = (node: CuMarkupNode, depth: number): void => {
		if (isReference(node)) {
			// A reference wrapper (a component usage) is not a DOM element: its
			// expanded HTML children stand in its place, at the same depth.
			for (const child of node.children) collect(child, depth);
			return;
		}
		entries.push({ node, depth, css: cssOfNode(node) });
		for (const child of node.children) collect(child, depth + 1);
	};
	for (const root of form.markup) collect(root, 0);

	const html: ReportSnapshotRow[] = [];
	const reader: (ReportSnapshotRow & { readonly states?: readonly string[]; readonly testId?: string | null })[] = [];

	entries.forEach((entry, at) => {
		const { node, depth, css } = entry;
		const id = `s${String(at)}`;
		const codeName = node.codeName ?? null;
		const line = node.line > 0 ? String(node.line) : null;
		const name = accessibleNameOf(node);
		const role = roleOf(node);
		const states = statesOf(node);
		const attrs = attributesOf(node);
		const testId = attrs["data-testid"] ?? attrs["data-test-id"] ?? attrs["data-test"] ?? null;
		const viaLabel = codeName !== null && codeName !== node.tag ? `  ← ${codeName}` : "";
		const tag = node.tag.toLowerCase();
		const origin = node.origin;
		const codeFrom = origin?.column ?? null;
		const codeTo =
			origin?.columnEnd === undefined
				? null
				: origin.lineEnd !== undefined && origin.lineEnd !== origin.line
					? Number.MAX_SAFE_INTEGER
					: origin.columnEnd;

		html.push({
			id,
			text: `<${tag}>${viaLabel}`,
			line,
			tag,
			via: node.via?.[node.via.length - 1] ?? null,
			codeName,
			codeLine: line,
			codeFrom,
			codeTo,
			depth,
			css,
			role,
			name,
		});

		// Only nodes that announce something get a reader row; a silent
		// container is skipped, but its children are still walked.
		if (role || name || states.length > 0 || testId) {
			const parts: string[] = [];
			if (role) parts.push(role);
			if (name) parts.push(`"${name}"`);
			if (states.length > 0) parts.push(states.join(" "));
			if (testId) parts.push(`testid=${testId}`);
			reader.push({
				id,
				text: parts.join(" · "),
				line,
				tag,
				via: node.via?.[node.via.length - 1] ?? null,
				codeName,
				codeLine: line,
				codeFrom,
				codeTo,
				depth,
				css,
				role,
				name,
				states,
				testId,
			});
		}
	});

	return { html, reader, available: true };
};

export { accessibleNameOf, roleOf, snapshotOf, statesOf };
