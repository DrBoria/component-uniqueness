"use strict";

// The FRAMEWORK matcher registry: React is the only live parser (the Angular and
// Vue playgrounds are stubs), so the registry answers React for every framework
// value and the workflow never branches on it.

import * as react from "./react";
import type { ComponentRecord } from "@md-code/component-uniqueness/normalizer/candidate";
import type { Observation } from "@md-code/utils/evidence/scoring";

type FrameworkMatcher = { matchFramework(candidate: ComponentRecord, canon: ComponentRecord): Observation[] };

const getFrameworkMatcher = (framework?: string): FrameworkMatcher => {
	void framework;

	return react;
};

export { getFrameworkMatcher, react };
