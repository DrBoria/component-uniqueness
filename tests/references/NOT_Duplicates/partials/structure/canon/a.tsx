import React from "react";


type ChipCommonProps = {
	/**
	 * A key of the zone's `colors.status` map; the chip reads that pair's
	 * background as its tint, its content as the label ink and its paint as the
	 * ring (README §3.4). The legal keys belong to the zone theme.
	 */
	$status?: string;
	/** Keep the label on one line even inside a wrapping row. */
	$nowrap?: boolean;
	/** The chosen pill of a filter row: the highlighted pair, whatever `$status` says. */
	$active?: boolean;
};

/**
 * The chip as text: a label inside a sentence, a cell or a row.
 */
export type ChipSpanProps = ChipCommonProps &
	React.HTMLAttributes<HTMLSpanElement> & {
		as?: "span";
	};

/**
 * The chip as a control: a filter that is one of a set, so it is a `<button>`
 * and takes every button attribute (a click, a disabled key, a name).
 */
export type ChipButtonProps = ChipCommonProps &
	React.ButtonHTMLAttributes<HTMLButtonElement> & {
		as: "button";
	};

export type ChipProps = ChipSpanProps | ChipButtonProps;

/**
 * A compact inline pill naming a short fact — a kind, a severity, a count — or
 * a filter that toggles. It is the same idea as `molecules/Badge` at a different
 * weight: the badge is a tag with the zone's inner padding, the chip is a pill
 * that sits inside a sentence or a table cell, so it is its own atom rather than
 * a flag on the badge (README §3.2: one name per shape, not one name for two
 * shapes). `as="button"` is the same shape as a control: the state it shows is
 * `$active` (the highlighted pair), never a colour of its own.
 */
export const Chip = (props: ChipProps) => {
	if (props.as === "button") {
		const { as, $status, $nowrap, $active, ...buttonProps } = props;
		return (
			<ChipBox as={as} type="button" $interactive $status={$status} $nowrap={$nowrap} $active={$active} {...buttonProps} />
		);
	}

	const { as, $status, $nowrap, $active, ...spanProps } = props;
	return <ChipBox as={as} $status={$status} $nowrap={$nowrap} $active={$active} {...spanProps} />;
};

import styled from "styled-components";

/**
 * The chip's surface: a compact pill whose three colours all come from one
 * `colors.status` pair — the tint as its background, the ink as its label, the
 * paint ring as a hairline (README §3.4: a status is one pair, never a colour
 * passed in). Without a status the chip falls back to the zone's `edge` chrome
 * pair, i.e. a neutral tag. `$active` swaps the pair for the zone's highlight,
 * so a chosen pill shows a state and not a colour of its own. Geometry is a
 * formula over the zone's rhythm, so the pill scales with the theme instead of
 * hard-coding a size.
 */
export const ChipBox = styled.span<{ $status?: string; $nowrap?: boolean; $active?: boolean; $interactive?: boolean }>`
	display: inline-flex;
	align-items: center;
	gap: calc(${({ theme }) => theme.offsets.elementContent} * 0.625);
	padding: calc(${({ theme }) => theme.offsets.elementContent} / 4) ${({ theme }) => theme.offsets.elementContent};
	border: ${({ theme }) => theme.border.size} solid
		${({ $status, theme }) =>
			($status ? theme.colors.status?.[$status] : undefined)?.paint ??
			theme.colors.status?.edge?.background ??
			theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	font-size: ${({ theme }) => theme.font.sizes.small};
	font-weight: ${({ theme }) => theme.font.weight.title};
	letter-spacing: ${({ theme }) => theme.font.spacing};
	white-space: ${({ $nowrap }) => ($nowrap ? "nowrap" : "normal")};
	cursor: ${({ $interactive }) => ($interactive ? "pointer" : "inherit")};
	background: ${({ $active, $status, theme }) =>
		$active
			? theme.colors.highlighted
			: (($status ? theme.colors.status?.[$status] : undefined)?.background ?? theme.colors.status?.edge?.paint ?? theme.colors.section)};
	color: ${({ $active, $status, theme }) =>
		$active
			? theme.colors.highlightedContent
			: (($status ? theme.colors.status?.[$status] : undefined)?.content ??
				theme.colors.status?.dim?.content ??
				theme.colors.sectionContent)};
`;
