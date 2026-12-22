"use strict";

// The same sheet and the same rule options, WITHOUT the ignores: the files under
// `dist/` and `tests/` are now part of what ESLint lints.
const parser = require("@typescript-eslint/parser");
const { plugin } = require("@md-code/component-uniqueness");

module.exports = [
	{ ignores: ["**/*.cjs"] },
	{
		files: ["**/*.tsx"],
		languageOptions: {
			parser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
		},
		plugins: { "md-code-components": plugin },
		rules: { "md-code-components/component-uniqueness": ["error", { componentsFolder: ["canon"] }] },
	},
];
