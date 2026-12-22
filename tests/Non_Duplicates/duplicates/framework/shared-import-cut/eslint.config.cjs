"use strict";

// The policy of this sheet: the product's default policy — no weights override,
// threshold 0.55 (config/schema.ts); the shared-import cut must leave the pair
// silent on its own. See README.md.
const parser = require("@typescript-eslint/parser");
const { createSagaRule } = require("@md-code/eslint-plugin/rule/create-saga-rule");
const product = require("@md-code/component-uniqueness");
const rule = createSagaRule(product.cuPlugin);

module.exports = [
	{
		files: ["**/*.tsx", "**/*.ts"],
		languageOptions: {
			parser,
			ecmaVersion: 2022,
			sourceType: "module",
			parserOptions: { ecmaFeatures: { jsx: true } },
		},
		plugins: { md: { rules: { "component-uniqueness": rule } } },
		settings: {
			memory: { budgetMb: 1024, batchSize: 200 },
			concurrency: { normalizeWorkers: 1, matchWorkers: 1, rescheduleEvery: 20 },
		},
		rules: {
			"md/component-uniqueness": [
				"error",
				{
					reportHtmlPath: "report.html",
					threshold: 0.55,
				},
			],
		},
	},
];
