import React from "react";

export type As = "div" | "span";
export const Comp = "div";
export const le = "div";
export const mp = "div";
export const a = "div";
export const ions = [];
export const emove = "info";
export const e = "info";
export const oveLabel = "info";
export const NoteBlock: React.FC<{ as: "div" | "span" }> = ({ as }) => null;

// A commented-out component is a comment, not a component: nothing here is
// parsed as JSX, so no candidate may come out of these lines.
// export const CommentedPanel: React.FC<{ code: string }> = ({ code }) => (
// 	<span><TooltipPrimitive content="To">{code}</TooltipPrimitive></span>
// );

/*
export const BlockCommentedPanel: React.FC<{ code: string }> = ({ code }) => (
	<span>
		<Icon name="in" />
		<TokenActionBar onRefresh={() => {}} onConvert={() => {}} />
	</span>
);
*/

// A template literal is a string, not JSX: the angle brackets inside it are text.
export const snippet = `
export const FromTemplate: React.FC = () => (
	<span><Icon name="in" /></span>
);
`;

/**
 * JSDoc is a comment. An example with markup in it is documentation, not a
 * second component.
 *
 * @example
 * <Stack><Text>hello</Text></Stack>
 */
export const documented = 1;

// A props TYPE block describes a shape; the JSX-looking text in its comments is
// prose, and the type itself is not a component.
export type PanelProps = {
	/** Rendered as <span>{code}</span> by the caller. */
	code: string;
	tone?: "info" | "ok";
};
