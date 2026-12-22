"use strict";

// The policy of this sheet: only the `structure` sign is weighed (weights are
// not renormalised, §5.0); the threshold is the product default — see README.md.
// The product's default policy (config/schema.ts) stays the document's own.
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
                                        weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 },
                                        threshold: 0.55,
                                },
                        ],
                },
        },
];
