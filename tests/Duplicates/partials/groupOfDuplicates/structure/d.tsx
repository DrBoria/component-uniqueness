import React from "react";
import styled from "styled-components";
import { withOffsetBottom } from "@md-code/styles";

const TrendBox = styled.div`
	border-bottom: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
	margin-bottom: ${withOffsetBottom};
	position: relative;
`;

const TrendPlot = styled.svg`
	display: block; /* no axes, no grid — the caller owns them */
	overflow: visible;
`;

const TrendDot = styled.circle<{ $raised: boolean }>`
	fill: ${({ $raised, theme }) => ($raised ? theme.colors.highlighted : theme.colors.secondaryText)};
`;

/** Points to a path, each value lifted from the bottom edge of the box. */
const trendPath = (values: readonly number[], width: number, height: number): string => {
	const stride = values.length <= 1 ? width : width / (values.length - 1);
	return values.map((value, index) => `${index === 0 ? "M" : "L"}${(index * stride).toFixed(2)},${(height - value * height).toFixed(2)}`).join(" ");
};

type TTrendSparklineProps = {
	values: readonly number[];
	$width?: number;
	$height?: number;
};

/**
 * A sparkline with the head of the series marked: the last point carries a dot
 * coloured by whether the series closed above its own middle — the "up or down"
 * reading the charts on the dashboard need at a glance.
 */
const TrendSparkline = ({ values, $width = 160, $height = 40 }: TTrendSparklineProps) => {
	const last = values[values.length - 1] ?? 0;
	const step = values.length > 1 ? $width / (values.length - 1) : $width;
	return (
		<TrendBox>
			<TrendPlot viewBox={`0 0 ${$width} ${$height}`} width={$width} height={$height}>
				<path d={trendPath(values, $width, $height)} fill="none" stroke="currentColor" strokeWidth="1.5" />
				<TrendDot $raised={last > 0.5} cx={(values.length - 1) * step} cy={$height - last * $height} r="2.5" />
			</TrendPlot>
		</TrendBox>
	);
};

export { TrendSparkline };
