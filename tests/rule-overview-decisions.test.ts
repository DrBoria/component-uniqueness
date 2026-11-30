import { afterAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { Linter } = require("eslint");
const plugin = require("../dist/index.js");

// The page is written by the RULE, so the rule path is the one that has to be
// proven: an ESLint `Linter` with this plugin, real files on disk, the exit-hook
// write. Every pair in it must state the two real spans (a multi-line component
// draws as a multi-line block, never one line), the weights the run was given in
// its options, and the share each signal carried.
const dirs: string[] = [];
const pluginDir = path.dirname(new URL(import.meta.url).pathname);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterAll(() => {
	for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
});

// Plain ES + JSX: ESLint's own parser accepts it, and the rule parses the file
// again itself (ts-morph). Long enough that the span is unambiguously multi-line.
const PANEL = `export function %%NAME%%({ title, items }) {
	const [open, setOpen] = useState(false);

	return (
		<section className="panel">
			<header className="panel-head">
				<h2 className="panel-title">{title}</h2>
				<button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
					Toggle
				</button>
			</header>
			<ul className="panel-list">
				{items.map((item) => (
					<li key={item} className="panel-item">
						{item}
					</li>
				))}
			</ul>
		</section>
	);
}
`;

const workspace = () => {
	// Inside the package on purpose: `Linter` only applies a flat config to a file
	// its `files` patterns match relative to the working directory.
	const root = fs.mkdtempSync(path.join(pluginDir, "tmp-rule-page-"));
	dirs.push(root);
	fs.mkdirSync(path.join(root, "canon"), { recursive: true });
	fs.mkdirSync(path.join(root, "app"), { recursive: true });
	fs.writeFileSync(path.join(root, "canon", "panel.tsx"), PANEL.replace("%%NAME%%", "Panel"));
	fs.writeFileSync(path.join(root, "app", "panel-copy.tsx"), PANEL.replace("%%NAME%%", "PanelCopy"));

	return root;
};

const readPayload = (outPath: string) => {
	const html = fs.readFileSync(outPath, "utf8");
	const open = html.indexOf('type="application/json"');
	const start = html.indexOf(">", open) + 1;

	return JSON.parse(html.slice(start, html.indexOf("</script>", start)));
};

describe("what the page states beside a pair the rule found", () => {
	it("the two real spans, the weights of the run and each signal's share", async () => {
		const root = workspace();
		const outPath = path.join(root, "components-overview.html");
		const filename = path.join(root, "app", "panel-copy.tsx");
		const weights = { name: 0.05, structure: 0.45, styles: 0.15, behavior: 0.15, a11y: 0.1, framework: 0.1 };
		const linter = new Linter();
		const messages = linter.verify(
			fs.readFileSync(filename, "utf8"),
			{
				files: ["**/*.tsx"],
				languageOptions: { ecmaVersion: 2022, sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
				plugins: { "md-code-components": plugin },
				rules: {
					"md-code-components/component-uniqueness": [
						"error",
						{
							root,
							componentsFolder: ["canon"],
							exportPath: "reports/components-catalog.json",
							overviewPath: "components-overview.html",
							// The shared index is not what this test is about: parse the files.
							indexPath: "off",
							weights,
						},
					],
				},
			},
			filename,
		);

		expect(messages.filter((m) => m.severity === 2)).not.toHaveLength(0);
		// The page is written from a debounced exit hook: one debounce interval.
		await sleep(1500);
		const data = readPayload(outPath);
		expect(data.pairs.length).toBeGreaterThan(0);

		const [pair] = data.pairs;
		// BOTH sides carry their span, and it is the span of the code: N lines of
		// source give N lines in the payload.
		for (const side of [pair.left, pair.right]) {
			expect(side.lines.length).toBe(side.endLine - side.startLine + 1);
			// A component written over a dozen lines must not arrive as one line.
			expect(side.lines.length).toBeGreaterThan(3);
		}

		// The weights are the ones the active options named, not the defaults.
		expect(data.meta.weights.structure).toBe(weights.structure);
		expect(data.meta.weights.name).toBe(weights.name);

		const finding = data.findings.find((f: any) => f.id === pair.findingId);
		expect(finding).toBeTruthy();
		const total = Object.values(finding.decision.weights as Record<string, number>).reduce((a, b) => a + b, 0);
		const applied = finding.decision.signals.filter((s: any) => s.applied);
		expect(applied.length).toBeGreaterThan(0);
		const top = [...applied].sort((a: any, b: any) => b.contribution - a.contribution)[0];
		expect(top.score).toBeGreaterThan(0);
		expect(top.contribution).toBeGreaterThan(0);
		// The percentage the page prints per lane IS the comparator's number:
		// contribution = score × weight / Σweights, and the score is the one the
		// board's model carries for that lane.
		for (const row of applied) {
			expect(row.contribution).toBeCloseTo((row.score * row.weight) / total, 10);
			const model = pair.analysis[row.key];
			expect(model, `no board model for lane ${row.key}`).toBeTruthy();
			expect(model.score).toBeCloseTo(row.score, 10);
		}
		// The headline sentence says which signal carried the verdict.
		expect(finding.decision.headline).toContain(top.label);
		expect(finding.decision.headline).not.toMatch(/\b0%/);
	});
});
