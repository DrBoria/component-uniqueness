import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { diffSheet, runReferenceSheet } from "@md-code/utils/testing/references";
import type { SheetExpectation } from "@md-code/utils/testing/references";
import { afterAll, expect, it } from "vitest";

// ── REFERENCE SHEETS AS THE ONLY TEST ──────────────────────────────────────
//
// A sheet is a folder with the four things a case needs: `b.tsx` (the
// application component), `canon/a.tsx` (the canonical component it may
// duplicate), `README.md` (what the sheet proves) and `expected.json` (the
// answer). The rule is run through the real ESLint CLI over a COPY of the sheet —
// the workspace is never written to — and only the public output is read: the
// messages of this rule.
//
// One test per sheet. Nothing here imports the rule, a matcher or a finding.

const testDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(testDir, "..");
const folder = path.join(testDir, "references");
const workDir = freshWorkDir("md-code-component-uniqueness-");

/** A fresh work folder, linked to the workspace's modules so a copied sheet config resolves its plugins. */
function freshWorkDir(prefix: string): string {
	const dir = mkdtempSync(path.join(tmpdir(), prefix));
	symlinkSync(path.join(packageDir, "..", "..", "node_modules"), path.join(dir, "node_modules"), "dir");

	return dir;
}

afterAll(() => {
	rmSync(workDir, { recursive: true, force: true });
});

/** Every sheet this task states, relative to `tests/references`. */
const SHEETS: readonly string[] = Object.freeze([
	"Duplicates/duplicates/structure/same-tree",
	"Duplicates/duplicates/structure/handwritten-vs-component",
	"Duplicates/duplicates/behavior/same-handlers",
	"Duplicates/duplicates/styles/same-classes",
	"Duplicates/duplicates/name/same-name-other-file",
	"Duplicates/duplicates/accessibility/same-announcements",
	"NOT_Duplicates/duplicates/structure/div-vs-button",
	"NOT_Duplicates/duplicates/accessibility/different-name",
	"NOT_Duplicates/duplicates/behavior/close-vs-submit",
	"NOT_Duplicates/duplicates/framework/shared-usage",
	"NOT_Duplicates/duplicates/framework/shared-import",
	"NOT_Duplicates/duplicates/framework/declared-vs-imported",
	"Duplicates/groupOfDuplicates/cluster",
	"Duplicates/groupOfDuplicates/structure",
	"NOT_Duplicates/groupOfDuplicates/structure",
]);

interface SheetFile {
	findings: {
		path: string;
		line?: number | null;
		code: string;
		severity?: 1 | 2 | "error" | "warn";
		members?: { name: string; path: string; line: number }[];
	}[];
}

/** A sheet may spell severity the way ESLint does; the message carries 1 or 2. */
const severityOf = (value: 1 | 2 | "error" | "warn" | undefined): 1 | 2 | undefined =>
	value === "error" ? 2 : value === "warn" ? 1 : value;

const expectationsOf = (dir: string): SheetExpectation[] => {
	const parsed = JSON.parse(readFileSync(path.join(dir, "expected.json"), "utf8")) as SheetFile;

	return parsed.findings.map((finding) => ({
		path: finding.path,
		line: finding.line ?? null,
		code: finding.code,
		severity: severityOf(finding.severity),
		...(finding.members === undefined ? {} : { members: finding.members }),
	}));
};

for (const sheet of SHEETS) {
	it(sheet, async () => {
		const sheetDir = path.join(folder, sheet);
		const run = await runReferenceSheet({
			sheetDir,
			workDir,
			eslintDir: path.join(packageDir, "node_modules/eslint"),
			configFile: path.join(testDir, "sheet-eslint.config.cjs"),
			ruleOptions: [],
			patterns: ["."],
			ruleId: "md-code-components/component-uniqueness",
			timeoutMs: 900_000,
		});
		const diff = diffSheet(run, expectationsOf(sheetDir));

		expect({
			missing: diff.missing,
			unexpected: diff.unexpected,
			severity: diff.severityMismatch,
			members: diff.members,
			run: diff.ok ? "ok" : run.stderr.slice(-2_000),
		}).toEqual({ missing: [], unexpected: [], severity: [], members: [], run: "ok" });
	}, 1_200_000);
}

/** The folder of an outside-root scenario: `app/` is the lint root, `ext/` its stated sibling. */
const OUTSIDE_ROOT = path.join(folder, "Index", "outside-root");

/** Run the sheet with ESLint STARTED INSIDE `app/`, so the stated sibling folder is outside the root. */
const outsideRootRun = (): string[] => {
	const runDir = mkdtempSync(path.join(tmpdir(), "md-code-component-uniqueness-outside-"));
	try {
		cpSync(OUTSIDE_ROOT, runDir, { recursive: true });
		symlinkSync(path.join(packageDir, "..", "..", "node_modules"), path.join(runDir, "node_modules"), "dir");
		const eslint = path.join(packageDir, "node_modules", "eslint", "bin", "eslint.js");
		const run = spawnSync(
			process.execPath,
			[eslint, "--no-warn-ignored", "--config", "eslint.config.cjs", "-f", "json", "."],
			{ cwd: path.join(runDir, "app"), encoding: "utf8" },
		);
		if ((run.status !== 0 && run.status !== 1) || run.stdout.trim() === "") {
			throw new Error(`outside-root: eslint printed no JSON\n${run.stderr.slice(-2_000)}`);
		}
		const report = JSON.parse(run.stdout) as { filePath: string; messages: { ruleId?: string; line: number; messageId?: string; message: string; severity: number }[] }[];
		const found: string[] = [];
		for (const file of report) {
			for (const message of file.messages) {
				if (message.ruleId !== "md-code-components/component-uniqueness") continue;
				const filePath = path.relative(runDir, file.filePath).split(path.sep).join("/");
				found.push(`${filePath}:${String(message.line)}:${message.messageId ?? message.message}:${String(message.severity)}`);
			}
		}

		return found.sort();
	} finally {
		rmSync(runDir, { recursive: true, force: true });
	}
};

it("Index/outside-root", () => {
	const expected = expectationsOf(OUTSIDE_ROOT)
		.map((entry) => `${entry.path}:${String(entry.line)}:${entry.code}:${String(entry.severity)}`)
		.sort();

	expect(outsideRootRun()).toEqual(expected);
}, 900_000);
