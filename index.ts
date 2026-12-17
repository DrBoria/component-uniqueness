"use strict";

// The package entry: the plugin ESLint loads, its one rule and the option type.
// The rule's own work lives in `rules/`, `normalizer/`, `matcher/`, `filter/`,
// `decision-maker.ts` and `report/`; everything shared is imported.

export { plugin, rule, rules } from "./rules";
export type { ComponentUniquenessOptions } from "./config/defaults";
