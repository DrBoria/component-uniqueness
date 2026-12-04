"use strict";

// The package entry: one rule, two severity spellings, and the option type.
// Everything else (`index/store`, `index/workflow`, the engine) is internal.

export { plugin, rule, rules } from "./rule";
export type { ComponentUniquenessOptions } from "./config/defaults";
