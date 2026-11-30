import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const main = require("../dist/main.js");
const { normalizeOptions, isIgnored } = require("../dist/config.js");
const whenReady = require("../dist/playgrounds/style.js").whenReady;

const pluginDir = path.resolve(__dirname, "..");
const relPosix = (abs: string) => path.relative(pluginDir, abs).split(path.sep).join("/");
const CANON_ROOTS = ["tests/NOT_duplicates/string-vs-component/lib"];
const APP_ROOTS = ["tests/NOT_duplicates/string-vs-component/app"];

describe("a component against a string", () => {
	it("the renamed copy is a duplicate; a file of strings and types is not a component", async () => {
		const config = normalizeOptions({ root: pluginDir, componentsFolder: CANON_ROOTS, rawHtml: true, parts: true, thresholds: { error: 0.4, warn: 0.2 } });
		await whenReady(config);
		const shouldSkip = (abs: string) => isIgnored(relPosix(abs), [], config.exclude);
		const comp = await main.buildComponentReport(
			{ appRoots: APP_ROOTS, minCluster: 3, verbose: false, rawHtml: true, parts: true },
			pluginDir,
			CANON_ROOTS,
			shouldSkip,
			config,
			null,
			[],
		);
		const summary = comp.matches.map((m: any) => ({ app: m.app.name, file: path.basename(m.app.path || m.app.file || "?"), canon: m.canon.name, tier: m.decision.tier, confidence: m.decision.confidence }));
		// The numbers behind this test, inside the repository: a test never writes to
		// a path outside the tree it belongs to.
		const dump = path.resolve(pluginDir, "..", "..", ".artifacts", "orch", "uniq-pages", "fixtures", "string-vs-component.json");
		require("node:fs").mkdirSync(path.dirname(dump), { recursive: true });
		require("node:fs").writeFileSync(dump, JSON.stringify({ files: comp.files, canon: comp.canonCount, matches: summary }, null, 1));
		expect(comp.files).toBe(2);
		expect(summary.some((s: any) => s.app === "ImportPanelCopy" && s.tier !== "none")).toBe(true);
		expect(summary.some((s: any) => s.file === "Types.ts")).toBe(false);
	});
});
