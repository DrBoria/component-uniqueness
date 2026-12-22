"use strict";

// A flat config array with an unknown key where ESLint validates keys: reading
// it throws, and the run must report that as one precise config error.
module.exports = [
	{
		files: ["**/*.tsx"],
		languageOptions: { parser: require("@typescript-eslint/parser"), basePath: "." },
	},
];
