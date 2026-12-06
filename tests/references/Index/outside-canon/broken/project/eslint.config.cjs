"use strict";

// The second negative twin of `../project`: `../shared` has a config ESLint
// cannot read, so the run must fail with the precise "cannot read the config"
// sentence that names the folder — never a stack trace, never silence.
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
