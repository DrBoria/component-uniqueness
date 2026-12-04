// Two screens that are TABLES, not browsers: the groups of duplicates the run
// found and the copied parts it could attribute to a canonical component.
//
// Both answer one question per row — "these N components are one thing", "this
// fragment is a slice of that component" — so both are read line by line, and a
// row carries only what a reader needs to decide where to go: the group's name
// and size, the places (relative POSIX paths, each one a link to its own diff),
// the sign that decided the comparison and the confidence.
//
// The screens own no vocabulary of their own: names, kinds, paths and signals all
// arrive in the payload; only the column captions are this page's words.

import { Chip } from "@md-code/components/chip";
import { Column } from "@md-code/components/containers";
import { Empty } from "@md-code/components/empty";
import { MonoText } from "@md-code/components/mono-text";
import { SubtleText } from "@md-code/components/subtle-text";
import Table, { ContentCell } from "@md-code/components/table";
import { TextLink } from "@md-code/components/text-link";
import { Highlighted } from "@md-code/components/typography";
import { buildHref } from "@md-code/sections/report";
import type { ReportData, ReportGroup, ReportPart } from "@md-code/sections/report";
import { fixed, location } from "@md-code/utils/format";
import React from "react";

import { Panel } from "./Panel";

const GROUP_COLS = "minmax(0, 14fr) minmax(0, 24fr) minmax(0, 7fr)";
const PART_COLS = "minmax(0, 16fr) minmax(0, 16fr) minmax(0, 7fr) minmax(0, 6fr)";

const GROUP_HEADER = [{ text: "Group" }, { text: "Components" }, { text: "Sign" }];
const PART_HEADER = [{ text: "The part (a)" }, { text: "Copied from (b)" }, { text: "Sign" }, { text: "Confidence" }];

/** A group as a reader says it: the name and how many components it holds. */
const titleOf = (group: ReportGroup) => `${group.name} (${group.count} component(s))`;

/** One place in the source: the path line, a link into its diff when it has one. */
const Place = ({ place, href }: { place: ReportGroup["canonical"]; href?: string | null }) =>
	place?.path ? (
		<MonoText $tone="faint" $size="small">
			{href ? (
				<TextLink href={href} $status="accent" $underline={false}>
					{location(place)}
				</TextLink>
			) : (
				location(place)
			)}
		</MonoText>
	) : (
		<SubtleText>—</SubtleText>
	);

const signCell = (sign?: string | null) =>
	sign ? (
		<Chip $nowrap>{sign}</Chip>
	) : (
		<SubtleText>—</SubtleText>
	);

/**
 * Every group the run found: what it is called, which components re-implement it
 * (each a link to the diff of that component against the canonical it copies) and
 * the signal that decided the pair.
 */
export const GroupTable = ({ data }: { data: ReportData }) => {
	const groups = data.groups;

	return (
		<Panel heading={`Groups of duplicates (${groups.length})`}>
			{groups.length === 0 ? (
				<Empty>No component copies another one in this run.</Empty>
			) : (
				<Table colsTemplate={GROUP_COLS} headerCols={GROUP_HEADER} size="small" scroll>
					{groups.map((group) => (
						<React.Fragment key={group.id}>
							<ContentCell>
								<Column>
									<Highlighted>{titleOf(group)}</Highlighted>
									{group.canonical ? (
										<MonoText $tone="faint" $size="small">
											replaces {location(group.canonical)}
										</MonoText>
									) : null}
								</Column>
							</ContentCell>
							<ContentCell>
								<Column>
									{group.members.map((member) => (
										<Place
											key={`${member.path ?? ""}#${member.name ?? ""}`}
											place={member}
											href={member.findingId ? buildHref("pair", { id: member.findingId }) : null}
										/>
									))}
								</Column>
							</ContentCell>
							<ContentCell>{signCell(group.sign)}</ContentCell>
						</React.Fragment>
					))}
				</Table>
			)}
		</Panel>
	);
};

/**
 * Every copied part the run could attribute: the fragment (a) and the canonical
 * component it is a slice of (b), with the sign and the confidence of that link.
 * The tool finds no parts today, so an empty run shows the count and says so.
 */
export const PartTable = ({ data }: { data: ReportData }) => {
	const parts: readonly ReportPart[] = data.parts ?? [];

	return (
		<Panel heading={`Partials (${parts.length})`}>
			{parts.length === 0 ? (
				<Empty>No copied parts in this run.</Empty>
			) : (
				<Table colsTemplate={PART_COLS} headerCols={PART_HEADER} size="small" scroll>
					{parts.map((part) => (
						<React.Fragment key={part.id}>
							<ContentCell>
								<Column>
									<Highlighted>{part.a?.name ?? "—"}</Highlighted>
									<Place place={part.a} />
								</Column>
							</ContentCell>
							<ContentCell>
								<Column>
									<Highlighted>{part.b?.name ?? "—"}</Highlighted>
									<Place place={part.b} />
								</Column>
							</ContentCell>
							<ContentCell>{signCell(part.sign)}</ContentCell>
							<ContentCell>
								<Highlighted>{fixed(part.confidence ?? Number.NaN)}</Highlighted>
							</ContentCell>
						</React.Fragment>
					))}
				</Table>
			)}
		</Panel>
	);
};
