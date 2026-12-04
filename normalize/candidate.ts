"use strict";

import { normalizeDom } from "./dom";
import { normalizeFramework } from "./framework";
import { rawClassTokens } from "@md-code/component-uniqueness/playgrounds/framework";

const buildCandidate = (comp, config) => ({
	...comp,
	dom: normalizeDom(comp.tree, config, comp.name),
	framework: normalizeFramework(comp.rawTree || comp.tree, comp.name),
	rawClasses: [...rawClassTokens(comp.rawTree || comp.tree)],
});

export { buildCandidate };
