"use strict";

// This sheet's OWN ESLint config: the whole answer to "which files are linted".
// `dist/` and `tests/` are ignored here, so the rule must never see them. The
// config files themselves are ignored too, so the linted set is exactly the
// sheet's TypeScript.
const parser = require("@typescript-eslint/parser");
const { plugin } = require("@md-code/component-uniqueness");

module.exports = [
	{ ignores: ["**/*.cjs", "**/dist/**", "**/tests/**"] },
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
