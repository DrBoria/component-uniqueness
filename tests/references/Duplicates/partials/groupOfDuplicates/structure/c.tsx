import React from "react";
import styled from "styled-components";
import type { TFullWidth } from "@md-code/styles";

const StripFrame = styled.div<TFullWidth>`
	background-color: ${({ theme }) => theme.colors.overlay};
	border-bottom: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
	display: flex;
	gap: ${({ theme }) => theme.offsets.tiny};
	width: ${({ $fullWidth }) => ($fullWidth ? "100%" : "auto")};
`;

const StripPlot = styled.svg`
	overflow: visible;
	display: block;
`;

const StripCaption = styled.span`
	font-size: ${({ theme }) => theme.fonts.size.tiny};
	color: ${({ theme }) => theme.colors.secondaryText};
	align-self: center;
`;

/** The same even spreading of points, one series per caller's row. */
const stripPath = (points: readonly number[], width: number, height: number): string => {
	const stride = points.length <= 1 ? width : width / (points.length - 1);
	return points.map((point, index) => `${index === 0 ? "M" : "L"}${(index * stride).toFixed(2)},${(height - point * height).toFixed(2)}`).join(" ");
};

type TSparklineStripProps = {
	series: readonly (readonly number[])[];
	caption?: string;
	$cellWidth?: number;
	$cellHeight?: number;
} & TFullWidth;

/**
 * A row of sparklines for one table row: a series per visible column, each drawn
 * in its own cell-sized plot, with an optional caption on the right.
 */
const SparklineStrip = ({ series, caption, $cellWidth = 48, $cellHeight = 18, $fullWidth }: TSparklineStripProps) => {
	return (
		<StripFrame $fullWidth={$fullWidth}>
			{series.map((points, index) => (
				<StripPlot key={index} viewBox={`0 0 ${$cellWidth} ${$cellHeight}`} width={$cellWidth} height={$cellHeight}>
					<path d={stripPath(points, $cellWidth, $cellHeight)} fill="none" stroke="currentColor" strokeWidth="1" />
				</StripPlot>
			))}
			{caption ? <StripCaption>{caption}</StripCaption> : null}
		</StripFrame>
	);
};

export { SparklineStrip };
