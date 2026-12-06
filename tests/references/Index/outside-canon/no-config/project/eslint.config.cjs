"use strict";

// The negative twin of `../project`: `../shared` has NO ESLint config at all, so
// ESLint lists no file for it and the run must fail with a precise sentence.
const parser = require("@typescript-eslint/parser");
const { plugin } = require("@md-code/component-uniqueness");

module.exports = [
	{
		files: ["**/*.tsx"],
		languageOptions: {
			parser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
		},
		plugins: { "md-code-components": plugin },
		rules: { "md-code-components/component-uniqueness": ["error", { componentsFolder: ["../shared"] }] },
	},
];
