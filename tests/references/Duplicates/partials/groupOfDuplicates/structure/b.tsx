import React from "react";
import styled from "styled-components";
import type { TWithBasicElementOffsets } from "@md-code/styles";

/**
 * A metric tile: the sparkline with its own label above it. The track is the
 * overlay surface with the hairline under it — the same frame the sparkline in
 * the component library draws around its plot.
 */
const MetricTrack = styled.div<TWithBasicElementOffsets>`
	background-color: ${({ theme }) => theme.colors.overlay};
	border-bottom: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
	padding: ${({ theme }) => theme.offsets.tiny} 0;
`;

const MetricLabel = styled.span`
	display: block;
	font-size: ${({ theme }) => theme.fonts.size.small};
	color: ${({ theme }) => theme.colors.secondaryText};
`;

const MetricPlot = styled.svg`
	display: block;
	overflow: visible;
`;

/** Spreads the values evenly and maps them onto the box, bottom edge down. */
const metricPath = (values: readonly number[], width: number, height: number): string => {
	const step = values.length > 1 ? width / (values.length - 1) : width;
	return values.map((value, index) => `${index === 0 ? "M" : "L"}${(index * step).toFixed(2)},${(height - value * height).toFixed(2)}`).join(" ");
};

type TMetricSparklineProps = {
	values: readonly number[];
	label: string;
	$width?: number;
	$height?: number;
} & TWithBasicElementOffsets;

/**
 * The metric tile used on the search dashboard: a label and the series under it.
 * The series colour follows the last value — accent above the threshold, muted
 * below it — so a tile can be read without the numbers.
 */
const MetricSparkline = ({ values, label, $width = 96, $height = 24, ...props }: TMetricSparklineProps) => {
	const last = values[values.length - 1] ?? 0;
	return (
		<MetricTrack {...props}>
			<MetricLabel>{label}</MetricLabel>
			<MetricPlot viewBox={`0 0 ${$width} ${$height}`} width={$width} height={$height}>
				<path
					d={metricPath(values, $width, $height)}
					fill="none"
					strokeWidth="1.5"
					strokeDasharray={last > 0.5 ? undefined : "3 2"}
				/>
			</MetricPlot>
		</MetricTrack>
	);
};

export { MetricSparkline };
