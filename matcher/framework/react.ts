"use strict";

// ── FRAMEWORK: which child components each side uses, what it passes to them,
//    and what each component ACCEPTS.
//
// Usage against usage: a child component used on both sides is the same framework
// fact; the props passed to a PAIRED usage are compared per prop name; and the
// accepted parameter list (`declProps`) is compared interface against interface.

import type { Observation } from "@md-code/utils/evidence/scoring";

import { CATEGORY, EVIDENCE_STATE, RULE } from "@md-code/component-uniqueness/constants";
import type { ComponentRecord, Usage } from "@md-code/component-uniqueness/normalizer/candidate";

interface UsagePair {
	readonly left: Usage;
	readonly right: Usage;
	readonly index: number;
}

const scored = (rule: string, matched: boolean, key: string): Observation => ({
	category: CATEGORY.Framework,
	rule,
	state: matched ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch,
	x: matched ? 1 : 0,
	correlationKey: key,
});

/** Pair usages by name in document order (a name used twice pairs by occurrence). */
const pairUsages = (left: readonly Usage[], right: readonly Usage[]): { pairs: UsagePair[]; leftOnly: Usage[]; rightOnly: Usage[] } => {
	const pairs: UsagePair[] = [];
	const used = new Set<number>();
	const leftOnly: Usage[] = [];
	for (const usage of left) {
		const found = right.findIndex((other, index) => !used.has(index) && other.name === usage.name);
		if (found < 0) {
			leftOnly.push(usage);
			continue;
		}
		used.add(found);
		pairs.push({ left: usage, right: right[found], index: pairs.length });
	}
	const rightOnly = right.filter((_, index) => !used.has(index));

	return { pairs, leftOnly, rightOnly };
};

const usageObservations = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const left = candidate.framework?.usages ?? [];
	const right = canon.framework?.usages ?? [];
	const { pairs, leftOnly, rightOnly } = pairUsages(left, right);
	const out: Observation[] = [];
	for (const pair of pairs) {
		const key = `usage:${pair.index}`;
		out.push(scored(RULE.ChildComponent, true, key));
		const a = new Set(pair.left.props);
		const b = new Set(pair.right.props);
		for (const prop of new Set([...a, ...b])) {
			out.push(scored(RULE.PassedProp, a.has(prop) && b.has(prop), `${key}:${prop}`));
		}
	}
	for (const usage of leftOnly) out.push(scored(RULE.ChildComponent, false, `usage:left:${usage.name}`));
	for (const usage of rightOnly) out.push(scored(RULE.ChildComponent, false, `usage:right:${usage.name}`));

	return out;
};

const acceptedPropObservations = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const a = new Set(candidate.declProps ?? []);
	const b = new Set(canon.declProps ?? []);

	return [...new Set([...a, ...b])].map((prop) => scored(RULE.AcceptedProp, a.has(prop) && b.has(prop), `accept:${prop}`));
};

/** Child usages, the props passed to paired usages, and the accepted parameters. */
const matchFramework = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => [
	...usageObservations(candidate, canon),
	...acceptedPropObservations(candidate, canon),
];

export { matchFramework };
