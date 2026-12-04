import React from "react";
import styled from "styled-components";
import type { TWithBasicElementOffsets } from "@md-code/styles";
import { withOffsetBottom } from "@md-code/styles";

/** The rail every entry hangs off: the section hairline, the rhythm offset. */
const TimelineRail = styled.ol<TWithBasicElementOffsets>`
	list-style: none;
	margin: 0 0 ${withOffsetBottom} 0;
	padding: 0 0 0 ${({ theme }) => theme.offsets.small};
	border-left: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
`;

/** One entry: a dot on the rail, a heading, and an optional body line. */
const TimelineEntry = styled.li`
	position: relative;
	padding: 0 0 ${({ theme }) => theme.offsets.small} ${({ theme }) => theme.offsets.small};

	&::before {
		content: "";
		position: absolute;
		left: calc(-1 * ${({ theme }) => `${theme.offsets.small} + ${theme.border.size}`});
		top: ${({ theme }) => theme.offsets.tiny};
		width: ${({ theme }) => theme.border.size};
		height: ${({ theme }) => theme.border.size};
		border-radius: 50%;
		background-color: ${({ theme }) => theme.colors.highlighted};
	}
`;

const EntryHead = styled.span`
	display: block;
	font-size: ${({ theme }) => theme.fonts.size.small};
	color: ${({ theme }) => theme.colors.primaryText};
`;

const EntryBody = styled.span`
	display: block;
	font-size: ${({ theme }) => theme.fonts.size.tiny};
	color: ${({ theme }) => theme.colors.secondaryText};
`;

type TTimelineEntry = {
	head: string;
	body?: string;
};

type TTimelineProps = {
	entries: readonly TTimelineEntry[];
} & TWithBasicElementOffsets;

/**
 * A vertical timeline: one rail, one dot per entry, the newest first. It keeps
 * no state and knows nothing about time — the caller passes the entries already
 * ordered and formatted.
 */
const Timeline = ({ entries, ...props }: TTimelineProps) => {
	return (
		<TimelineRail {...props}>
			{entries.map((entry, index) => (
				<TimelineEntry key={index}>
					<EntryHead>{entry.head}</EntryHead>
					{entry.body ? <EntryBody>{entry.body}</EntryBody> : null}
				</TimelineEntry>
			))}
		</TimelineRail>
	);
};

export { Timeline, TimelineEntry, EntryHead, EntryBody };
