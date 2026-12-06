import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// The overview SPA (report/user-report/src) uses extensionless imports that
// esbuild resolves; vitest needs the same hint to load those modules in tests.
const extensionless = {
	name: "extensionless-imports",
	resolveId(source: string, importer: string | undefined) {
		if (!importer || !source.startsWith(".")) return null;
		const base = path.resolve(path.dirname(importer), source);
		for (const suffix of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
			const candidate = base + suffix;
			if (fs.existsSync(candidate)) return candidate;
		}
		return null;
	},
};

export default defineConfig({
	plugins: [extensionless],
	resolve: {
		// Tests import the page models from `tests/Model` by package alias: a relative
		// `../Model/...` is not allowed, and the package export map only points at `dist`.
		alias: {
			"@md-code/component-uniqueness/tests": fileURLToPath(new URL("./tests", import.meta.url)),
			"@md-code/sections": fileURLToPath(new URL("../sections", import.meta.url)),
		},
	},
	test: {
		include: ["tests/**/*.test.ts"],
		testTimeout: 120000,
		hookTimeout: 120000,
	},
});
