"use strict";

// The canon folder's own config: it lists the components it holds and no rule
// of this package runs there.
module.exports = [
	{ ignores: ["**/*.cjs"] },
	{
		files: ["**/*.tsx"],
		languageOptions: {
			parser: require("@typescript-eslint/parser"),
			parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
		},
	},
];
