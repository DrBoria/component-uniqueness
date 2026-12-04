import path from "node:path";
import { fileURLToPath } from "node:url";

import { findingsOfReport, referenceSheets, runReferenceSheet, type ReportFormat } from "@md-code/utils/tests";
import { expect, it } from "vitest";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folder = path.join(packageDir, "tests/references");

// The headings and the totals sentence THIS report writes.
const REPORT: ReportFormat = {
	headings: { error: /^##\s+Error\b/, warning: /^##\s+Warning\b/ },
	summary: /Found (?<duplicate>\d+) duplicate component\(s\) and (?<similar>\d+) similar component\(s\)/,
};

// The kind a row's id prints in front of `:` → the code the sheet speaks.
const CODES = { duplicate: "duplicate", similar: "similar", part: "partDuplicate" } as const;

const input = {
	packageDir,
	plugin: "md-code-components",
	rule: "component-uniqueness",
	catalog: "component-catalog.json",
	folder,
	options: { componentsFolder: ["canon"], tsconfig: "tsconfig.json" },
	catalogKeys: { groups: ["groups"], partials: ["parts"] },
	readFindings: (stderr: string) => findingsOfReport(stderr, REPORT),
	codes: CODES,
};

for (const sheet of referenceSheets(folder)) {
	it(sheet, async () => {
		const run = await runReferenceSheet({ ...input, sheet });

		expect({ missing: run.comparison.onlyLeft, unexpected: run.comparison.onlyRight }).toEqual({ missing: [], unexpected: [] });
	}, 300_000);
}
