"use strict";

// The config a reference sheet is linted with. It exports a FUNCTION so the
// runner can hand a sheet its own rule options; the plugin is resolved by its
// package name, exactly as a consumer of the published package would.
//
// `canon` is the sheet's own canonical folder: `b.tsx` is the application
// component and `canon/a.tsx` the canonical component it may duplicate.

module.exports = (ruleOptions) => [
	{
		files: ["**/*.tsx"],
		languageOptions: {
			parser: require("@typescript-eslint/parser"),
			parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
		},
		plugins: { "md-code-components": require("@md-code/component-uniqueness").plugin },
		rules: {
			"md-code-components/component-uniqueness": ["error", { componentsFolder: ["canon"], ...(ruleOptions?.[0] ?? {}) }],
		},
	},
];
