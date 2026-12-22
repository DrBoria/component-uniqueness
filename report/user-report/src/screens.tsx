// The route → screen map. One switch, no state: the hash says which screen is
// open and what it focuses, the sections draw it.

import { Stack } from "@md-code/components/stack";
import {
	FRAME_WORDS,
	FindingsTable,
	FolderBrowser,
	Meta,
	PairBrowser,
	SummaryBoard,
	VerdictPanel,
	buildHref,
	pairDecisionOf,
} from "@md-code/sections/report";
import type { ReportData } from "@md-code/sections/report";
import React from "react";

import { CLI_NOTE, engine, snapshotDeps } from "./engines";
import { MODES, NOUN, comparedNote, memberWord, statsOf, statusOf } from "./vocabulary";

/** The page line printed when a pair was compared without shared declarations. */
const EXCLUDED_USAGE_PAGE = "Compared without shared usage: ";

export interface ReportScreenProps {
	/** The tab the address bar names (already validated by the router). */
	tab: string;
	/** The tab's query parameters: `folder`, `id`. */
	params: Readonly<Record<string, string>>;
	data: ReportData;
}

/**
 * The shared declarations the open pair was compared WITHOUT. A group row points
 * at its representative member's pair, exactly as `pairDecisionOf` does.
 */
const excludedOf = (data: ReportData, id: string | undefined): readonly string[] => {
	if (id === undefined) return [];
	const row = data.findings.find((match) => match.id === id);
	const pairId = row?.pairId ?? id;
	const pair = data.pairs.find((entry) => entry.findingId === pairId);
	const value = pair?.excluded;

	return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
};

/** The open tab's screen, with this report's vocabulary installed on it. */
export const ReportScreen = ({ tab, params, data }: ReportScreenProps) => {
	switch (tab) {
		case "folders":
			return (
				<FolderBrowser
					data={data}
					params={params}
					statusOf={statusOf}
					modes={MODES}
					engine={engine}
					snapshotDeps={snapshotDeps}
					cliNote={CLI_NOTE}
				/>
			);
		case "pair": {
			const excluded = excludedOf(data, params.id);
			const selectedFinding = data.findings.find((finding) => finding.id === params.id);
			const selectedPair = data.pairs.find(
				(pair) => pair.findingId === (selectedFinding?.pairId ?? params.id),
			);
			const pairTitle = typeof selectedPair?.title === "string" ? selectedPair.title : undefined;

			return (
				<Stack as="div">
					<PairBrowser
						data={data}
						selected={params.id}
						modes={MODES}
						statusOf={statusOf}
						hrefOf={(id) => buildHref("pair", { id })}
						note={pairTitle}
						engine={engine}
						snapshotDeps={snapshotDeps}
						cliNote={CLI_NOTE}
						localLabel={`Local ${NOUN}`}
						canonicalLabel={`Canonical ${NOUN}`}
						membersLabel={FRAME_WORDS.otherMembers}
					/>
					<VerdictPanel config={data.config} decision={pairDecisionOf(data, params.id)} />
					{excluded.length > 0 && (
						<Meta>
							{EXCLUDED_USAGE_PAGE}
							{excluded.join(", ")}
						</Meta>
					)}
				</Stack>
			);
		}
		case "findings":
			return (
				<FindingsTable
					data={data}
					statusOf={statusOf}
					kinds={data.kinds}
					localLabel={`Local ${NOUN}`}
					canonicalLabel={`Canonical ${NOUN}`}
					note={<>of {data.stats.findings} · click a row for the diff and the full decision</>}
				/>
			);
		default:
			return (
				<SummaryBoard
					data={data}
					statusOf={statusOf}
					stats={statsOf(data)}
					note={comparedNote(data.meta)}
					memberWord={memberWord}
				/>
			);
	}
};
