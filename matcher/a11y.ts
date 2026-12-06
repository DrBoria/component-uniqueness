"use strict";

// ── ACCESSIBILITY: the announced lists, paired by position ──────────────────
//
// The lists come from `normalize/a11y` (implicit roles included). Role, name and
// each single state attribute are their own observations: a `disabled` is not
// folded into one joined string with `aria-expanded`, and a different accessible
// name is a mismatch, never a soft 0.2.

import type { Observation } from "@md-code/utils/evidence/scoring";

import { CATEGORY, EVIDENCE_STATE, RULE } from "@md-code/component-uniqueness/constants";
import { announcementsOf } from "@md-code/component-uniqueness/normalize/a11y";
import type { Announcement } from "@md-code/component-uniqueness/normalize/a11y";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalize/candidate";

const scored = (rule: string, matched: boolean, key: string): Observation => ({
	category: CATEGORY.Accessibility,
	rule,
	state: matched ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch,
	x: matched ? 1 : 0,
	correlationKey: key,
});

const stateObservations = (left: Announcement, right: Announcement, key: string): Observation[] => {
	const a = new Map(left.states.map((entry) => [entry.name, entry.value]));
	const b = new Map(right.states.map((entry) => [entry.name, entry.value]));

	return [...new Set([...a.keys(), ...b.keys()])].map((name) =>
		scored(RULE.State, a.get(name) !== undefined && a.get(name) === b.get(name), key),
	);
};

/** One observation per announced item, paired by position in the announcement list. */
const matchA11y = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const left = announcementsOf(candidate.tree ?? null);
	const right = announcementsOf(canon.tree ?? null);
	const out: Observation[] = [];
	const size = Math.max(left.length, right.length);
	for (let index = 0; index < size; index += 1) {
		const a = left[index];
		const b = right[index];
		const key = `announce:${index}`;
		if (a && b) {
			if (a.role || b.role) out.push(scored(RULE.Role, a.role === b.role, key));
			if (a.name || b.name) out.push(scored(RULE.Name, a.name === b.name, key));
			out.push(...stateObservations(a, b, key));
		} else if (a) {
			if (a.role) out.push(scored(RULE.Role, false, key));
			if (a.name) out.push(scored(RULE.Name, false, key));
			for (const entry of a.states) out.push(scored(RULE.State, false, `${key}:${entry.name}`));
		} else if (b) {
			if (b.role) out.push(scored(RULE.Role, false, key));
			if (b.name) out.push(scored(RULE.Name, false, key));
			for (const entry of b.states) out.push(scored(RULE.State, false, `${key}:${entry.name}`));
		}
	}

	return out;
};

export { matchA11y };
