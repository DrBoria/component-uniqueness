"use strict";

// The consumer shape: ONE flat config, all four products through createSagaRule.
// The sheet's own architecture.yaml carries one FA rule (`no-tailwind`); the
// three pair products run their default policy over the duplicates.md pairs.
const parser = require("@typescript-eslint/parser");
const { createSagaRule } = require("@md-code/eslint-plugin/rule/create-saga-rule");
const { cuPlugin } = require("@md-code/component-uniqueness");
const { euPlugin } = require("@md-code/entities-uniqueness");
const { uuPlugin } = require("@md-code/utils-uniqueness");
const { faPlugin } = require("@md-code/follow-architecture");

const componentsRule = createSagaRule(cuPlugin);
const utilsRule = createSagaRule(uuPlugin);
const entitiesRule = createSagaRule(euPlugin);
const architectureRule = createSagaRule(faPlugin);

module.exports = [
	{
		files: ["**/*.ts", "**/*.tsx"],
		languageOptions: {
			parser,
			ecmaVersion: 2022,
			sourceType: "module",
			parserOptions: { ecmaFeatures: { jsx: true } },
		},
		plugins: {
			"md-code-components": { rules: { "component-uniqueness": componentsRule } },
			"md-code-utils": { rules: { "utils-uniqueness": utilsRule } },
			"md-code-entities": { rules: { "entities-uniqueness": entitiesRule } },
			"md-code-arch": { rules: { "follow-architecture": architectureRule } },
		},
		settings: {
			memory: { budgetMb: 1024, batchSize: 200 },
			concurrency: { normalizeWorkers: 1, matchWorkers: 1, rescheduleEvery: 20 },
		},
		rules: {
			"md-code-components/component-uniqueness": ["error", { reportHtmlPath: "report.html" }],
			"md-code-utils/utils-uniqueness": ["error", { reportHtmlPath: "report.html" }],
			"md-code-entities/entities-uniqueness": ["error", { reportHtmlPath: "report.html" }],
			"md-code-arch/follow-architecture": [
				"error",
				{ architecturePath: "architecture.yaml", reportHtmlPath: "report.html" },
			],
		},
	},
];
