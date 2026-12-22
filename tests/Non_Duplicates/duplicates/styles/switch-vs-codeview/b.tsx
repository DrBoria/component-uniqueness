import React, { useMemo } from "react";
import type { ReactNode } from "react";
import { useTheme } from "styled-components";
import type { DefaultTheme } from "styled-components";
import type { StatusKeyOf } from "@md-code/styles";

/**
 * One matched line range, RELATIVE to the snippet's first line (`from`/`to` are
 * 0-based offsets into the lines the caller passed). `why` titles the tinted
 * lines; when omitted it reads "matched".
 */
export interface CodeViewMatch {
	from: number;
	to: number;
	why?: string;
}

/** A consumer-supplied highlighter: `(code, lang) => html`. */
export type CodeHighlight = (code: string, lang: string) => string;

export interface CodeViewProps<TTheme extends DefaultTheme = DefaultTheme> {
	/** The head caption. The head renders only when this is set (like CodePanel). */
	title?: ReactNode;
	/**
	 * Pre-highlighted HTML. WINS over `code`/`highlight` when provided, so a
	 * consumer that owns its grammar (a highlighter such as highlight.js) keeps full
	 * control of the code markup.
	 */
	html?: string;
	/** Raw source. Highlighted via `highlight`, else the default Prism highlighter. */
	code?: string;
	/** Language id passed to the highlighter (default `typescript`). */
	lang?: string;
	/** Optional highlighter; absent → the library's default Prism highlighter. */
	highlight?: CodeHighlight;
	/**
	 * Any key of the current theme's `colors.status` map (README §3.4/§3.4 zone
	 * chrome). Drives the ✓/✗ framing via that status pair.
	 */
	tone?: StatusKeyOf<TTheme>;
	/** A footer note under the code body. */
	note?: ReactNode;
	/** CSS `max-height` of the scrollable code body (default `320px`). */
	max?: string;
	/** An extra slot rendered after the note (badges, actions). */
	mark?: ReactNode;
	/** Line ranges to tint and title, relative to the snippet's first line. */
	matched?: readonly CodeViewMatch[] | null;
}

/** The presentation glyph for a tone; only `bad`/`good` get one. */
const glyphFor = (tone: string | undefined): string | null => (tone === "bad" ? "✗" : tone === "good" ? "✓" : null);

/** Wraps one highlighted line in the matched span when a range covers it. */
const wrapMatchedLine = (line: string, index: number, matched: readonly CodeViewMatch[]): string => {
	const hit = matched.find((range) => index >= range.from && index <= range.to);
	if (!hit) return line;
	const why = String(hit.why ?? "matched").replace(/"/g, "&quot;");
	return `<span class="md-codeview-matched" title="${why}">${line}</span>`;
};

/**
 * The shared code-display surface (README §5.5/§6): a framed, optionally titled
 * snippet with a scrollable monospace body, an optional note and mark slot, and
 * tinted matched lines.
 *
 * It reads the NEAREST theme — it nests no provider of its own — so its colours
 * follow the zone it is placed in (a dark zone stays dark). Render it inside a
 * code zone (`codeEditor` for light standalone use, `codeBoard` for a board on a
 * dark page) for the monospace text role; the palette otherwise comes from
 * the surrounding theme.
 */
export const CodeView = <TTheme extends DefaultTheme = DefaultTheme>({
	title,
	html,
	code,
	lang = "typescript",
	highlight,
	tone,
	note,
	max = "320px",
	mark,
	matched = null,
}: CodeViewProps<TTheme>): React.JSX.Element => {
	// `useTheme` is untyped-generic in this styled-components version; the
	// nearest theme is the caller's `TTheme` (a `DefaultTheme` subtype).
	const theme = useTheme() as TTheme;

	const tonePair = tone ? theme.colors.status?.[tone] : undefined;
	const edge = theme.colors.status?.edge?.background ?? theme.colors.sectionContent;
	const dim = theme.colors.status?.dim?.content ?? theme.colors.sectionContent;
	const neutralHeadBg = `color-mix(in srgb, ${theme.colors.sectionContent} 3%, transparent)`;
	const tint = `color-mix(in srgb, ${theme.colors.highlighted} 14%, transparent)`;
	const pad = theme.offsets.elementContent;

	const border = tonePair?.background ?? edge;
	const headBg = tonePair?.background ?? neutralHeadBg;
	const headText = tonePair?.content ?? dim;
	const markColor = tonePair?.content ?? theme.colors.highlighted;

	const bodyHtml = useMemo(() => {
		const source = html ?? (code != null ? (highlight ?? defaultHighlight)(code, lang) : "");
		if (!matched?.length) return source;
		// Highlighted spans never cross a newline for the grammars in use, so
		// splitting on `\n` keeps each line's markup intact and lets a matched line
		// be wrapped in one tint span (the CodePanel mechanism, renamed).
		return source
			.split("\n")
			.map((line, index) => wrapMatchedLine(line, index, matched))
			.join("\n");
	}, [html, code, highlight, lang, matched]);

	// The matched tint is a class the injected HTML carries with it, so its rule
	// is a plain computed CSS string (not a styled template) — no lint surface.
	const matchedCss = `.md-codeview-matched{display:inline-block;min-width:100%;background:${tint};box-shadow:inset 3px 0 0 ${theme.colors.highlighted};margin:0 calc(-1 * ${pad});padding:0 ${pad} 0 calc(${pad} - 3px);}`;

	const glyph = tone ? glyphFor(tone) : null;

	return (
		<Frame $border={border}>
			{title != null ? (
				<Head $bg={headBg} $text={headText} $border={edge}>
					{glyph ? <Mark $color={markColor}>{glyph}</Mark> : null}
					<span>{title}</span>
				</Head>
			) : null}
			<Body $max={max} $tabSize={2} $lineHeight="1.55">
				{matched?.length ? <style>{matchedCss}</style> : null}
				<code dangerouslySetInnerHTML={{ __html: bodyHtml }} />
			</Body>
			{note ? (
				<Note $color={dim} $border={edge}>
					{note}
				</Note>
			) : null}
			{mark}
		</Frame>
	);
};

// The DEFAULT highlighter for standalone/library use of CodeView.
//
// CodeView never hard-depends on a highlighter for its frame: a consumer may
// pass pre-highlighted `html` (a caller keeps its own highlighter) or its own
// `highlight` function. Only when neither is supplied does the molecule fall
// back to this module, which uses Prism (already a `@md-code/components`
// dependency). Only TypeScript / JavaScript / JSON / YAML are registered: the
// library shows architecture code, and registering fewer grammars keeps the
// bundle small.

import Prism from "prismjs";
import "prismjs/components/prism-javascript.js";
import "prismjs/components/prism-typescript.js";
import "prismjs/components/prism-json.js";
import "prismjs/components/prism-yaml.js";

/** Language aliases Prism does not guarantee, mapped to a registered id. */
const ALIASES: Readonly<Record<string, string>> = {
	ts: "typescript",
	js: "javascript",
	yml: "yaml",
};

/** Escapes text so an unknown grammar still yields safe, intact markup. */
const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Highlights `code` as `lang` with Prism, defaulting to TypeScript. Falls back
 * to escaped plain text when the grammar is not registered, so the output is
 * always a valid HTML string.
 */
export const defaultHighlight = (code: string, lang = "typescript"): string => {
	const resolved = ALIASES[lang] ?? lang;
	const grammar = Prism.languages[resolved];
	if (!grammar) return escapeHtml(code);
	return Prism.highlight(code, grammar, resolved);
};

import styled from "styled-components";

export interface FrameProps {
	$border: string;
}

/** The frame: a bordered, rounded surface on the zone's `section` colour. The
 *  border ink is resolved by the component and handed in, so a zone-chrome key
 *  (`status.edge`) is never read straight from a styled template. */
export const Frame = styled.div<FrameProps>`
	border: ${({ theme }) => theme.border.size} solid ${({ $border }) => $border};
	border-radius: ${({ theme }) => theme.border.radius};
	background: ${({ theme }) => theme.colors.section};
	overflow: hidden;
`;

export interface HeadProps {
	$bg: string;
	$text: string;
	$border: string;
}

/** The head caption: a status/neutral wash plus the theme's code text role. Its
 *  background, ink and hairline are resolved by the component. */
export const Head = styled.div<HeadProps>`
	display: flex;
	align-items: center;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	padding: ${({ theme }) => theme.offsets.elementContent};
	background: ${({ $bg }) => $bg};
	border-bottom: ${({ theme }) => theme.border.size} solid ${({ $border }) => $border};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ $text }) => $text};
`;

/** The ✓/✗ glyph: the title weight of the theme in the tone's ink. */
export const Mark = styled.span<{ $color: string }>`
	font-weight: ${({ theme }) => theme.font.weight.title};
	color: ${({ $color }) => $color};
`;

/** The scrollable code body: monospace text role, a caller-bounded height and
 *  the caller's rhythm values (line-height, tab-size) as transient props. */
export const Body = styled.pre<{ $max: string; $tabSize: number; $lineHeight: string }>`
	margin: 0;
	padding: ${({ theme }) => theme.offsets.elementContent};
	overflow: auto;
	max-height: ${({ $max }) => $max};
	font-family: ${({ theme }) => theme.font.family.text};
	font-size: ${({ theme }) => theme.font.sizes.regular};
	line-height: ${({ $lineHeight }) => $lineHeight};
	tab-size: ${({ $tabSize }) => $tabSize};

	code {
		font-family: inherit;
		font-size: inherit;
		display: block;
	}
`;

export interface NoteProps {
	$color: string;
	$border: string;
}

/** The footer note: a dim ink above a dashed hairline, both resolved by the
 *  component. */
export const Note = styled.div<NoteProps>`
	padding: ${({ theme }) => theme.offsets.elementContent};
	font-size: ${({ theme }) => theme.font.sizes.small};
	color: ${({ $color }) => $color};
	border-top: ${({ theme }) => theme.border.size} dashed ${({ $border }) => $border};
`;
