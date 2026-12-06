"use strict";

import { KIND, SIDE, TIER } from "@md-code/component-uniqueness/constants";

import { signOf } from "./signs";

// Grouping components BY SIMILARITY. A group is a CONNECTED COMPONENT of the
// pair graph: every component reachable from another through a `duplicate`
// pair belongs to the same group. Members carry the per-pair numbers so the
// group row can show the strongest and weakest link.

const placeKey = (place) => `${place?.path ?? ""}#${place?.name ?? ""}`;

const memberOf = (place, finding) => ({
	findingId: finding.id,
	name: place?.name ?? "—",
	path: place?.path ?? null,
	line: place?.line ?? null,
	score: finding.score,
	tier: finding.tier,
	side: place?.side ?? SIDE.App,
});

const buildGroups = (findings) => {
	const parent = new Map();
	const find = (x) => {
		if (!parent.has(x)) parent.set(x, x);
		let root = x;
		while (parent.get(root) !== root) root = parent.get(root);
		let cur = x;
		while (parent.get(cur) !== root) {
			const next = parent.get(cur);
			parent.set(cur, root);
			cur = next;
		}

		return root;
	};
	const union = (a, b) => {
		const ra = find(a);
		const rb = find(b);
		if (ra !== rb) parent.set(ra, rb);
	};

	const pairs = findings.filter((f) => f.kind === KIND.Duplicate);
	for (const f of pairs) union(placeKey(f.left), placeKey(f.right));

	const components = new Map();
	for (const f of pairs) {
		const root = find(placeKey(f.left));
		if (!components.has(root)) components.set(root, { members: new Map(), findingIds: [] });
		const comp = components.get(root);
		comp.findingIds.push(f.id);
		for (const place of [f.left, f.right]) {
			const key = placeKey(place);
			if (!comp.members.has(key)) comp.members.set(key, memberOf(place, f));
		}
	}

	const groups = [...components.entries()].map(([root, comp]) => {
		const members = [...comp.members.values()];
		const scores = members.map((m) => m.score).filter((c) => Number.isFinite(c));
		// The group is named after the component that is the problem — the local one
		// — and it is the kind of the strongest link: a group of duplicates is a
		// group of duplicates, not a missing-component cluster.
		const locals = members.filter((m) => m.side === SIDE.App);
		const name = (locals.length ? locals : members).map((m) => m.name).sort()[0] ?? "—";

		return {
			id: `group:${root}`,
			kind: KIND.Duplicate,
			name,
			canonical: null,
			members,
			findingIds: comp.findingIds,
			count: members.length,
			maxScore: scores.length ? Math.max(...scores) : null,
			minScore: scores.length ? Math.min(...scores) : null,
			duplicates: members.filter((m) => m.tier === TIER.Error).length,
		};
	});

	return groups
		.filter((g) => g.count >= 3)
		.sort(
			(a, b) => b.count - a.count || (b.minScore ?? 0) - (a.minScore ?? 0) || a.name.localeCompare(b.name),
		);
};

// A CLUSTER is the engine's own group: one canonical component that N local
// components re-implemented without importing it. It reaches the page from
// `missingClusters`, not from the pairs (the cluster's matches are taken out of
// the pair list before the verdicts are written), so it is turned into the same
// group shape the pair graph produces: name, members, sign, confidences.
const sideOf = (entity) => ({
	name: entity?.name ?? "—",
	path: entity?.sourceFile ?? entity?.path ?? null,
	line: entity?.line ?? null,
});

const buildClusters = (clusters, pairIdOf) =>
	(clusters ?? [])
		.map((cluster) => {
			const matches = [...(cluster.matches ?? [])].sort(
				(a, b) => (b.decision?.score ?? b.decision?.confidence ?? 0) - (a.decision?.score ?? a.decision?.confidence ?? 0),
			);
			const members = matches.map((match) => ({
				findingId: pairIdOf(match),
				...sideOf(match.app),
				score: match.decision?.score ?? match.decision?.confidence ?? null,
				tier: match.tier ?? null,
				sign: signOf(match.decision),
				side: SIDE.App,
			}));
			const scores = members.map((m) => m.score).filter((c) => Number.isFinite(c));
			const canon = sideOf(cluster.canon);

			return {
				id: `cluster:${canon.path ?? ""}#${canon.name}#${cluster.name ?? ""}`,
				kind: KIND.Duplicate,
				name: cluster.name ?? canon.name,
				canonical: canon,
				members: members.map(({ sign, ...member }) => member),
				sign: members[0]?.sign ?? null,
				findingIds: members.map((m) => m.findingId).filter(Boolean),
				// Owners, not findings: the canonical plus every local that matched it.
				count: members.length + (canon.path ? 1 : 0),
				maxScore: scores.length ? Math.max(...scores) : null,
				minScore: scores.length ? Math.min(...scores) : null,
				duplicates: members.filter((m) => m.tier === TIER.Error).length,
			};
		})
		.filter((group) => group.count >= 3)
		.sort((a, b) => b.count - a.count || (b.minScore ?? 0) - (a.minScore ?? 0));

export { buildClusters, buildGroups };
