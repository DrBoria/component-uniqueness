"use strict";

// The lint root is `app/`; the config states the sibling canon folder. The
// machine folders under `ext/` are ignored, so their copies are never reported.
const parser = require("@typescript-eslint/parser");
const { plugin } = require("@md-code/component-uniqueness");

module.exports = [
	{
		files: ["**/*.tsx", "../ext/**/*.tsx"],
		ignores: ["**/node_modules/**", "**/dist/**"],
		languageOptions: {
			parser,
			parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
		},
		plugins: { "md-code-components": plugin },
		rules: { "md-code-components/component-uniqueness": ["error", { componentsFolder: ["../ext/components"] }] },
	},
];
