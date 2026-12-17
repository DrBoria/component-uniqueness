"use strict";

// ── STYLES: the declarations of the paired elements, one family per property ─
//
// Structure decides WHICH elements correspond; styles ask whether they are the
// same thing visually. Every declaration of a pair is compared once: its property
// belongs to exactly one family (offsets, layout, typography, colours,
// interaction), looked up in that order, so no declaration is counted twice.
//
// There is no small-set discount and no per-family coefficient: one observation
// per (element pair, property), and the family's rule weight says what it counts.

import type { Observation } from "@md-code/utils/evidence/scoring";

import {
	CATEGORY,
	EVIDENCE_STATE,
	STYLE_FAMILY_ORDER,
	STYLE_PREFIXES,
	STYLE_PROPERTIES,
} from "@md-code/component-uniqueness/constants";
import { alignmentOf } from "@md-code/component-uniqueness/matcher/structure";
import type { ComponentRecord, DomNode } from "@md-code/component-uniqueness/normalizer/candidate";

/** The family that owns a CSS property, or null when the model compares no such property. */
const familyOf = (property: string): string | null => {
	const prop = property.toLowerCase();
	for (const family of STYLE_FAMILY_ORDER) {
		if (STYLE_PROPERTIES[family].includes(prop)) return family;
		if (STYLE_PREFIXES[family].some((prefix) => prop.startsWith(prefix))) return family;
	}

	return null;
};

/** One declaration value, as the comparison reads it. */
const normalised = (value: string): string => value.replace(/\s+/g, " ").trim().toLowerCase();

/** The declarations both elements were rendered with, keyed by property. */
const declarationsOf = (node: DomNode): Readonly<Record<string, string>> => node.css ?? {};

const stateOf = (a: string | undefined, b: string | undefined): Observation["state"] => {
	if (a === undefined || b === undefined) return EVIDENCE_STATE.Mismatch;
	if (a === "" || b === "") return EVIDENCE_STATE.Unavailable;

	return normalised(a) === normalised(b) ? EVIDENCE_STATE.Match : EVIDENCE_STATE.Mismatch;
};

/** One observation per property of the pair (the union of both sides' declarations). */
const matchStyles = (candidate: ComponentRecord, canon: ComponentRecord): Observation[] => {
	const out: Observation[] = [];
	for (const pair of alignmentOf(candidate, canon).pairs) {
		const left = declarationsOf(pair.left);
		const right = declarationsOf(pair.right);
		const key = `element:${pair.index}`;
		for (const property of new Set([...Object.keys(left), ...Object.keys(right)])) {
			const family = familyOf(property);
			if (family === null) continue;
			const state = stateOf(left[property], right[property]);
			out.push({
				category: CATEGORY.Styles,
				rule: family,
				state,
				correlationKey: key,
				...(state === EVIDENCE_STATE.Unavailable
					? {}
					: { x: state === EVIDENCE_STATE.Match ? 1 : 0 }),
			});
		}
	}

	return out;
};

export { familyOf, matchStyles };
