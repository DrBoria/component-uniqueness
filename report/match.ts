"use strict";

// ── THE RULE'S OWN MESSAGES ─────────────────────────────────────────────────
//
// One match per component line: the best canonical it repeats. A group of
// duplicates is ONE match: its message names every pair inside it and the
// correspondences the page draws as lanes, built from the SAME `linksBySignal`
// answer the page uses, so the console and the browser cannot word it
// differently.
//
// The frame — where a message is placed and how ESLint prints it — is
// `@md-code/eslint-plugin/report/cli`; this module only says WHAT was matched.

import { groupsOf } from "@md-code/utils/algos";

import { KIND } from "@md-code/component-uniqueness/constants";
import type { CorpusComponent } from "@md-code/component-uniqueness/filter";
import { groupConnectionsOf, groupMessageOf } from "@md-code/component-uniqueness/report/group-message";
import type { GroupLinkSource } from "@md-code/component-uniqueness/report/group-message";
import { analyze } from "@md-code/component-uniqueness/report/observed/index";
import { linksBySignal } from "@md-code/component-uniqueness/report/user-report/data/links";
import { planGroup } from "@md-code/component-uniqueness/report/user-report/data/group-plan";
import type { PlanMatch } from "@md-code/component-uniqueness/report/user-report/data/group-plan";
import type { Match } from "@md-code/component-uniqueness/decision-maker";
import type { Match as EslintMatch } from "@md-code/eslint-plugin/report/cli";

/** The page's identity of one pair: the key the group plan folds. */
const pairIdOf = (match: Match): string =>
	`${KIND.Duplicate}:${match.app.path}#${match.app.name}=>${match.canon.path}#${match.canon.name}`;

/** The component identity the group plan names: `path#name`. */
const entityIdOf = (component: CorpusComponent): string => `${component.path}#${component.name}`;

const lineOf = (component: CorpusComponent | undefined): number => component?.line ?? 1;

/** The match one decided pair makes: the better canonical for a component line. */
const pairMatches = (matches: readonly Match[]): EslintMatch[] => {
	const byLine = new Map<string, Match[]>();
	for (const match of matches) {
		const key = `${match.app.path}#${match.app.name}#${match.app.line ?? 1}`;
		byLine.set(key, [...(byLine.get(key) ?? []), match]);
	}
	const out: EslintMatch[] = [];
	for (const candidates of byLine.values()) {
		candidates.sort(
			(left, right) =>
				right.decision.score - left.decision.score ||
				left.canon.path.localeCompare(right.canon.path) ||
				left.canon.name.localeCompare(right.canon.name),
		);
		const best = candidates[0];
		out.push({
			file: best.app.path,
			line: best.app.line ?? 1,
			column: 1,
			endLine: best.app.endLine ?? best.app.line ?? 1,
			endColumn: 1,
			messageId: best.kind,
			data: { reason: best.reason },
		});
	}

	return out;
};

/** The source span a group message draws a lane on: the component's own lines. */
const spanOfComponent = (component: CorpusComponent) => ({
	name: component.name,
	path: component.path,
	line: component.line,
	startLine: component.span?.startLine ?? component.line ?? 1,
	endLine: component.span?.endLine ?? component.endLine ?? component.line ?? 1,
	lines: [...(component.span?.lines ?? [])],
	missing: false,
});

/** The lanes of one pair, resolved with the SAME calls the page makes. */
const linksOfPair = (left: CorpusComponent, right: CorpusComponent, decision: Match["decision"]): GroupLinkSource["links"] => {
	const analysis = analyze(left, right, decision);

	return linksBySignal(analysis, spanOfComponent(left), spanOfComponent(right));
};

/** One group's message, built from its own pairs. */
const groupMessageOfPlan = (matches: readonly Match[], plan: ReturnType<typeof planGroup>): string => {
	if (plan === null) return "";
	const sources: GroupLinkSource[] = [];
	for (const tab of plan.tabs) {
		const match = matches.find((entry) => pairIdOf(entry) === tab.pairId);
		if (match === undefined) continue;
		const anchorFirst = entityIdOf(match.canon) === plan.anchor;
		const left = anchorFirst ? match.canon : match.app;
		const right = anchorFirst ? match.app : match.canon;
		sources.push({ leftPath: left.path, rightPath: right.path, links: linksOfPair(left, right, match.decision) });
	}

	return groupMessageOf({ connections: groupConnectionsOf(sources) });
};

/** What the group plan reads: the kept pairs, in the page's own shape. */
const planMatchesOf = (matches: readonly Match[]): PlanMatch[] =>
	matches.map((match) => ({
		id: pairIdOf(match),
		kind: KIND.Duplicate,
		score: match.decision.score,
		left: { path: match.app.path, name: match.app.name },
		right: { path: match.canon.path, name: match.canon.name },
	}));

/** Every group of duplicates as the shared component rule finds it. */
export const groupsOfMatches = (matches: readonly Match[], groupMinMembers: number) =>
	groupsOf(
		matches
			.filter((match) => match.kind === KIND.Duplicate)
			.map((match) => ({ a: entityIdOf(match.canon), b: entityIdOf(match.app), score: match.decision.score ?? 0 })),
		groupMinMembers,
	);

export type GroupRecord = { readonly id: string; readonly members: readonly string[]; readonly anchor: string };

/** One group message, placed at a file ESLint visits. */
export type GroupMatch = {
	readonly group: GroupRecord;
	readonly match: EslintMatch;
	readonly foldedIds: readonly string[];
};

/**
 * Every group as one message: the group's pairs are folded into it, and the
 * message is filed at its anchor when the linter visits that file, else at the
 * first member it visits, else at the run's own first file.
 */
export const groupMatches = (input: {
	readonly matches: readonly Match[];
	readonly components: ReadonlyMap<string, CorpusComponent>;
	readonly reportable: ReadonlySet<string>;
	readonly statementFile: string | undefined;
	readonly groupMinMembers: number;
}): { groups: GroupRecord[]; matches: EslintMatch[]; foldedIds: ReadonlySet<string> } => {
	const groups = groupsOfMatches(input.matches, input.groupMinMembers);
	const planned = planMatchesOf(input.matches);
	const out: GroupRecord[] = [];
	const matches: EslintMatch[] = [];
	const folded = new Set<string>();
	for (const group of groups) {
		const plan = planGroup({ members: group.members, canonical: group.anchor }, planned);
		if (plan === null) continue;
		const otherMembers = plan.tabs.map((tab) => tab.member);
		const place =
			[plan.anchor, ...otherMembers].find((member) => input.reportable.has(member.split("#")[0] ?? "")) ?? input.statementFile;
		if (place === undefined) continue;
		const at = place.split("#");
		const file = at[0] ?? "";
		const component = input.components.get(place);
		const line = lineOf(component);
		const message = groupMessageOfPlan(input.matches, plan);
		out.push({ id: `group:${plan.anchor}`, members: group.members, anchor: plan.anchor });
		matches.push({
			file,
			line,
			column: 1,
			endLine: line,
			endColumn: 1,
			messageId: KIND.GroupOfDuplicates,
			data: { reason: message },
		});
		for (const id of plan.foldedIds) folded.add(id);
	}

	return { groups: out, matches, foldedIds: folded };
};

/** The pair matches a group absorbed print nothing: the group's row is their only row. */
export const matchesOfDecisions = (matches: readonly Match[], foldedIds: ReadonlySet<string>): EslintMatch[] =>
	pairMatches(matches.filter((match) => !foldedIds.has(pairIdOf(match))));

export { entityIdOf, pairIdOf };
