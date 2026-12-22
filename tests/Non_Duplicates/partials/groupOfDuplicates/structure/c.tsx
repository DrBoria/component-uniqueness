import React from "react";
import styled from "styled-components";
import { withOffsetBottom } from "@md-code/styles";

/** The rail of one row: only the hairline and the rhythm offset survive. */
const RowRail = styled.div`
	margin-bottom: ${withOffsetBottom};
	border-left: ${({ theme }) => `${theme.border.size} solid ${theme.colors.sectionContent}`};
	padding-left: ${({ theme }) => theme.offsets.tiny};
`;

const RowHead = styled.span`
	color: ${({ theme }) => theme.colors.primaryText};
	display: block;
	font-size: ${({ theme }) => theme.fonts.size.small};
`;

const RowNote = styled.span`
	display: block;
	color: ${({ theme }) => theme.colors.secondaryText};
	font-size: ${({ theme }) => theme.fonts.size.tiny};
`;

type TTimelineRowProps = {
	title: string;
	note?: string;
};

/**
 * One timeline entry pulled out of the list so a table can carry it: the rail
 * and the two text lines of the entry, with no dot and no ordering of its own.
 */
const TimelineRow = ({ title, note }: TTimelineRowProps) => {
	return (
		<RowRail>
			<RowHead>{title}</RowHead>
			{note ? <RowNote>{note}</RowNote> : null}
		</RowRail>
	);
};

export { TimelineRow };
