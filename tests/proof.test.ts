import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, expect, it } from "vitest";

// ── BLACK-BOX PROOF OF THE NEW SHELL ───────────────────────────────────────
//
// The fixture is two files: `app/Card.tsx` repeats `lib/Card.tsx`, the only
// canonical folder the run is configured with. ESLint's own Node API runs the
// BUILT plugin over a copy of the fixture, so nothing of this package's
// internals is imported here.
//
// First run: one `duplicate`. Second run: the same pair is declared a known
// duplicate by `knownDuplicates`, and the rule says nothing.

const require = createRequire(import.meta.url);
const testDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(testDir, "..");
const fixture = path.join(testDir, "proof");
const { ESLint } = require(path.join(packageDir, "node_modules/eslint"));

const CONFIG = (knownDuplicates: readonly string[]): string => `"use strict";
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
		rules: {
			"md-code-components/component-uniqueness": [
				"error",
				{ componentsFolder: ["lib"], knownDuplicates: ${JSON.stringify(knownDuplicates)} },
			],
		},
	},
];
`;

const made: string[] = [];

afterAll(() => {
	for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

/** A fresh copy of the fixture with its own config and a link to the workspace modules. */
const runOf = async (knownDuplicates: readonly string[]): Promise<{ ruleId: string | null; messageId: string | null }[]> => {
	const dir = mkdtempSync(path.join(tmpdir(), "md-code-cu-proof-"));
	made.push(dir);
	cpSync(fixture, dir, { recursive: true });
	symlinkSync(path.join(packageDir, "..", "..", "node_modules"), path.join(dir, "node_modules"), "dir");
	writeFileSync(path.join(dir, "eslint.config.cjs"), CONFIG(knownDuplicates), "utf8");
	// The controller keeps its index under the root's `node_modules`; the link
	// makes that the workspace's cache, so this proof starts from a cold index.
	rmSync(path.join(packageDir, "..", "..", "node_modules", ".cache", "md-code", "index.sqlite"), { force: true });
	const results = await new ESLint({ cwd: dir }).lintFiles(["."]);

	return results.flatMap((result) =>
		result.messages.map((message) => ({ ruleId: message.ruleId ?? null, messageId: message.messageId ?? null })),
	);
};

it("one duplicate, then no match when the pair is a declared known duplicate", async () => {
	const cold = await runOf([]);
	expect(cold.filter((message) => message.ruleId === "md-code-components/component-uniqueness")).toEqual([
		{ ruleId: "md-code-components/component-uniqueness", messageId: "duplicate" },
	]);

	const excused = await runOf(["app/**", "lib/**"]);
	expect(excused).toEqual([]);
}, 900_000);

