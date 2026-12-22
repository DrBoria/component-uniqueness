"use strict";

// A project config whose canon folder is OUTSIDE this lint root: `../shared` is
// its own ESLint root and answers for itself.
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
