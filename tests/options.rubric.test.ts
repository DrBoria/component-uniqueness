import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runReferenceSheet } from "@md-code/utils/testing/references";
import type { SheetRun } from "@md-code/utils/testing/references";
import { afterAll, expect, it } from "vitest";

// ── THE RUBRIC'S OWN OPTIONS REACH THE VERDICT ─────────────────────────────
//
// `genericTagPartial` and `groupMinMembers` were module constants until they
// became options; this is the black box that says the resolved options, not the
// constants, decide. One sheet (`groupOfDuplicates/structure`: one canonical and
// three owners) and one option per run, so the direction of every claim is the
// option's and nothing else.

const testDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(testDir, "..");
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

/** Everything about the run that no test below varies. */
const SHEET = {
	sheetDir: path.join(testDir, "references/Duplicates/groupOfDuplicates/structure"),
	workDir,
	eslintDir: path.join(packageDir, "node_modules/eslint"),
	configFile: path.join(testDir, "sheet-eslint.config.cjs"),
	patterns: ["."],
	ruleId: "md-code-components/component-uniqueness",
	timeoutMs: 900_000,
} as const;

const idsOf = (run: SheetRun): (string | null)[] => run.messages.map((message) => message.messageId);

it("groupMinMembers and genericTagPartial are read from the resolved options", async () => {
	// The sheet scores under the default 0.5 cut while the matchers are mid-refactor,
	// so the cut is opened to 0.01 to read the verdicts; the option under test is
	// the only thing that moves between the runs.
	const base = await runReferenceSheet({ ...SHEET, ruleOptions: [{ decision: { threshold: 0.01 } }] });
	// Three owners of one canonical: the default `groupMinMembers: 3` groups all three.
	expect(idsOf(base)).toEqual(["groupOfDuplicates", "groupOfDuplicates", "groupOfDuplicates"]);
	// A member floor above three keeps the same pairs, now as plain duplicates.
	const loose = await runReferenceSheet({ ...SHEET, ruleOptions: [{ decision: { threshold: 0.01 }, groupMinMembers: 10 }] });
	expect(idsOf(loose)).toEqual(["duplicate", "duplicate", "duplicate"]);
	// A generic-tag partial weight of 0 drops the one pair that leans on it; two owners
	// left are below the group count, so two plain duplicates remain.
	const strict = await runReferenceSheet({ ...SHEET, ruleOptions: [{ decision: { threshold: 0.01 }, genericTagPartial: 0 }] });
	expect(idsOf(strict)).toEqual(["duplicate", "duplicate"]);
	// The cut is read too: raised above every score it silences all three pairs.
	expect((await runReferenceSheet({ ...SHEET, ruleOptions: [{ decision: { threshold: 0.99 } }] })).messages).toEqual([]);
}, 1_200_000);
