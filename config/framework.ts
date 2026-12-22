"use strict";

// packages/component-uniqueness/config/framework.ts — the framework resolver choice (§1.6).
//
// CU reads markup: the single framework (react / vue / angular) is passed once
// in the product configuration and selects one markup adapter from
// `@md-code/utils/normalize/markup/` (§1.6). CU creates NO framework-specific
// tables or indexes: JSX markup (`<section className="...">`), Vue templates
// (`<section :class="...">`) and Angular templates (`<section [class]="...">`)
// are all projected into one canonical DOM tree and one key family
// (`cu:dom:tag:*`). The react resolver is the default the product ships with.

/**
 * The framework resolvers the product uses (§1.6): the single active framework
 * of a CU run. The concrete markup adapter arrives with the normalize stage;
 * here the choice is declared — CU is a react product, and no
 * framework-specific index is created for any other framework.
 */
export const cuFrameworkResolvers = (): readonly Record<string, unknown>[] => [
	{ framework: "react" },
];
