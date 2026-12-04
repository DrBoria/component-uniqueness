"use strict";

// The SIGN that decided a comparison, as the report prints it: one short name
// ("struct", "styles", "behav"…) per pair, group or copied part.
//
// A decision reaches the page in one of two shapes. A finding carries the
// EXPLAINED one (`signals` as rows, each with its contribution already
// computed); the engine's own matches carry the RAW one (`signals` keyed by
// name). Both answer the same question — which signal produced this verdict —
// so both are read here, once, instead of in every collector.

import { explain } from "@md-code/component-uniqueness/report/explain";

/** The signal rows a decision carries, whichever shape it arrived in. */
const rowsOf = (decision) => {
	if (!decision || !decision.signals) return [];

	return Array.isArray(decision.signals) ? decision.signals : explain(decision).signals;
};

/** The short name of the strongest applied signal, or null when none applied. */
const signOf = (decision) => {
	const rows = rowsOf(decision).filter((row) => row && row.applied !== false);
	if (rows.length === 0) return null;
	const top = rows.reduce((best, row) => ((row.contribution ?? 0) > (best.contribution ?? 0) ? row : best), rows[0]);

	return top.short ?? top.key ?? null;
};

export { signOf };
