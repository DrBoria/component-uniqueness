"use strict";

import { KIND, TIER } from "@md-code/component-uniqueness/constants";

// ── ONE GROUP OF DUPLICATES, AS ONE ROW ─────────────────────────────────────
//
// A group is EVERY duplicate pair among the same set of components — the
// anchor's pairs and the pairs between two non-anchor members alike. The page
// shows one row for it: the canonical on the left, every other member switchable
// on the right. This plan says which pairs the row absorbs and which pair each
// switch opens. A member joined to the anchor only through another member opens
// the strongest pair that still connects it to the group.
//
// The engine and the page read this same plan, so the rule's group message and
// the page's group row can never disagree about which members exist or which
// pair is the weakest.

/** The two sides a page match names: an entity id is `path#name`. */
export interface PlanPlace {
	readonly path?: string | null;
	readonly name?: string | null;
}

/** The page match fields a group plan reads. */
export interface PlanMatch {
	readonly id: string;
	readonly kind?: string;
	readonly tier?: string;
	readonly score?: number | null;
	readonly left?: PlanPlace | null;
	readonly right?: PlanPlace | null;
}

/** The engine's own group: its members and, when it has one, its anchor. */
export interface PlanGroupInput {
	readonly members: readonly string[];
	readonly canonical?: string | null;
}

/** One switchable member tab: the pair it opens, and whether it joins the anchor. */
export interface GroupTab {
	readonly member: string;
	readonly pairId: string;
	readonly score: number | null;
	readonly direct: boolean;
}

/** What one group row absorbs, and what each of its tabs opens. */
export interface GroupPlan {
	readonly anchor: string;
	readonly tabs: readonly GroupTab[];
	readonly foldedIds: readonly string[];
	readonly chosen: GroupTab;
	readonly score: number | null;
	readonly hasError: boolean;
}

interface GroupEdge {
	readonly match: PlanMatch;
	readonly a: string;
	readonly b: string;
}

const placeId = (place?: PlanPlace | null): string => (place ? `${place.path ?? ""}#${place.name ?? ""}` : "");

/** Every duplicate pair whose TWO sides are members of this group. */
const edgesOf = (input: PlanGroupInput, matches: readonly PlanMatch[]): readonly GroupEdge[] => {
	const members = new Set(input.members);

	return matches
		.filter((match) => match.kind === KIND.Duplicate)
		.map((match) => ({ match, a: placeId(match.left), b: placeId(match.right) }))
		.filter((edge) => edge.a !== edge.b && members.has(edge.a) && members.has(edge.b));
};

/** The strongest edge of a list — a member joined through another one opens this. */
const strongestOf = (edges: readonly GroupEdge[]): GroupEdge | undefined =>
	edges.reduce<GroupEdge | undefined>(
		(best, edge) => (best === undefined || (edge.match.score ?? 0) > (best.match.score ?? 0) ? edge : best),
		undefined,
	);

/** The weakest tab of a list — the group row shows it on the right. */
const weakestOf = (tabs: readonly GroupTab[]): GroupTab =>
	tabs.reduce((weakest, tab) => ((tab.score ?? 0) < (weakest.score ?? 0) ? tab : weakest));

/** One tab per non-anchor member: its direct pair, or the strongest connecting one. */
const tabsOf = (anchor: string, input: PlanGroupInput, edges: readonly GroupEdge[]): readonly GroupTab[] => {
	const tabs: GroupTab[] = [];
	for (const member of input.members) {
		if (member === anchor) continue;
		const incident = edges.filter((edge) => edge.a === member || edge.b === member);
		const direct = incident.find((edge) => edge.a === anchor || edge.b === anchor);
		const edge = direct ?? strongestOf(incident);
		if (edge === undefined) continue;
		const raw = edge.match.score;
		const score = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
		tabs.push({ member, pairId: edge.match.id, score, direct: direct !== undefined });
	}

	return tabs;
};

/**
 * The row plan for one engine group: the anchor, every other member as a tab,
 * every intra-group pair as folded. `null` when no pair joins the group to its
 * anchor, so the caller keeps the old row instead of inventing one.
 */
const planGroup = (input: PlanGroupInput, matches: readonly PlanMatch[]): GroupPlan | null => {
	const anchor = input.canonical ?? input.members[0];
	if (anchor === undefined) return null;
	const edges = edgesOf(input, matches);
	const tabs = tabsOf(anchor, input, edges);
	if (tabs.length === 0) return null;

	const direct = tabs.filter((tab) => tab.direct);
	const chosen = weakestOf(direct.length > 0 ? direct : tabs);
	const scores = (direct.length > 0 ? direct : tabs)
		.map((tab) => tab.score)
		.filter((score): score is number => score !== null);

	return {
		anchor,
		tabs,
		foldedIds: edges.map((edge) => edge.match.id),
		chosen,
		score: scores.length > 0 ? Math.min(...scores) : null,
		hasError: edges.some((edge) => edge.match.tier === TIER.Error),
	};
};

export { planGroup };
