// The page's card: a raised box with a heading line above its content.
//
// `@md-code/sections` keeps a `Panel` of its own next to the report views but
// does not export it (no `./default/report/Panel/index` entry), so this page
// carries its own copy: the same shape — a heading, then the content — drawn
// with the tokens the neighbouring blocks already read.
//
// The card owns no palette: every colour and every length below is a field of
// the report theme the page is already inside, so this module imports nothing
// but react and styled-components.

import React from "react";
import styled from "styled-components";

export interface PanelProps {
	/** The card's heading, drawn on its own line above the content. */
	heading?: React.ReactNode;
	children?: React.ReactNode;
}

/** The card itself: the lifted surface, a hairline and the section padding. */
const Box = styled.section`
	background: ${({ theme }) => theme.colors.overlay};
	border: ${({ theme }) => theme.border.size} solid
		${({ theme }) => theme.colors.status?.edge?.background ?? theme.colors.highlighted};
	border-radius: ${({ theme }) => theme.border.radius};
	padding: ${({ theme }) => theme.offsets.section};
	min-width: 0;
	max-width: 100%;
`;

/** The heading line: one baseline, wrapping when the card narrows. */
const Head = styled.header`
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.offsets.betweenElements};
	margin-bottom: ${({ theme }) => theme.offsets.betweenElements};
	min-width: 0;
`;

/** The heading in the theme's title role: large step, title weight, tracking. */
const Title = styled.h2`
	font-size: ${({ theme }) => theme.font.sizes.large};
	font-weight: ${({ theme }) => theme.font.weight.title};
	letter-spacing: ${({ theme }) => theme.font.spacing};
	margin: 0;
	flex: 1 1 auto;
	min-width: 0;
	overflow-wrap: anywhere;
`;

export const Panel = ({ heading, children }: PanelProps) => (
	<Box data-testid="panel">
		{heading ? (
			<Head>
				<Title>{heading}</Title>
			</Head>
		) : null}
		{children}
	</Box>
);
