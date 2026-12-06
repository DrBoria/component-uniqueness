"use strict";

// ── MATCHERS · the one registry ─────────────────────────────────────────────
//
// Six matchers, one per category of the engine's vocabulary. Each says WHAT was
// compared (an `Observation[]`); none of them scores, weights, gates or decides.
// The verdict belongs to `@md-code/utils/evidence/scoring` alone.
//
//   structure     the rendered element lists, aligned in document order
//   styles        the declarations of the paired elements, per property family
//   behavior      the authored handlers and the interactivity of the tags
//   accessibility what a screen reader announces
//   framework     child components, passed props and accepted props
//   name          spelling, tokens and the file basename

import type { Observation } from "@md-code/utils/evidence/scoring";

import { matchA11y } from "./a11y";
import { matchBehavior } from "./behavior";
import { matchFramework } from "./framework/react";
import { matchName } from "./name";
import { matchStructure } from "./structure";
import { matchStyles } from "./styles";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalize/candidate";

/** Every observation one pair produces, in no particular order. */
const observationsOf = (candidate: ComponentRecord, canon: ComponentRecord, genericTagPartial?: number): Observation[] => [
	...matchStructure(candidate, canon, genericTagPartial),
	...matchStyles(candidate, canon),
	...matchBehavior(candidate, canon),
	...matchA11y(candidate, canon),
	...matchFramework(candidate, canon),
	...matchName(candidate, canon),
];

export { matchA11y, matchBehavior, matchFramework, matchName, matchStructure, matchStyles, observationsOf };
