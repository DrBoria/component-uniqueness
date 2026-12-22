import React from "react";
import styled from "styled-components";
import type { TWithBasicElementOffsets, TFullWidth } from "@md-code/styles";
import { withOffsetBottom, withOffsetsRight } from "@md-code/styles";

/**
 * The track the plot sits on: the overlay surface with the section content
 * hairline under it, plus the caller's rhythm offsets — the shape ProgressBar
 * owns for its own track, so a sparkline and a bar read as one family.
 */
const SparklineTrack = styled.div<TWithBasicElementOffsets & TFullWidth>`
	background-color: ${({ theme }) => theme.colors.overlay};
	border-bottom: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
	display: block;
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
`;

/** The plot itself: no axes, no labels, no grid — the caller owns all three. */
const SparklinePlot = styled.svg`
	display: block;
	overflow: visible;
	color: ${({ theme }) => theme.colors.highlighted};
`;

/**
 * Points to an SVG path. The points are spread evenly along the width, each
 * value picks the height up from the bottom edge (0 = flat line, 1 = the top),
 * so a single point draws a dot and an empty series draws nothing at all.
 */
const pathOf = (points: readonly number[], width: number, height: number): string => {
	const step = points.length > 1 ? width / (points.length - 1) : width;
	return points
		.map((point, index) => `${index === 0 ? "M" : "L"}${(index * step).toFixed(2)},${(height - point * height).toFixed(2)}`)
		.join(" ");
};

type TSparklineProps = {
	points: readonly number[];
	$width?: number;
	$height?: number;
} & TWithBasicElementOffsets &
	TFullWidth;

/**
 * A line chart of `points` (0–1): edge to edge, no axes and no legend — the
 * smallest thing that still shows a trend in a table cell.
 */
const Sparkline = ({ points, $width = 120, $height = 32, ...props }: TSparklineProps) => {
	return (
		<SparklineTrack {...props}>
			<SparklinePlot viewBox={`0 0 ${$width} ${$height}`} width={$width} height={$height}>
				<path d={pathOf(points, $width, $height)} fill="none" stroke="currentColor" strokeWidth="1.5" />
			</SparklinePlot>
		</SparklineTrack>
	);
};

export { Sparkline };
