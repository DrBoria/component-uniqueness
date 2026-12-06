"use strict";

// The React overview bundle.
//
// `scripts/build-report-bundle.mjs` compiles `src/` with esbuild at PACKAGE BUILD
// time and writes the minified IIFE into the package's build folder. This module
// reads that asset and nothing else: a published package needs neither esbuild
// nor React at runtime, and nothing is compiled, cached or written here.
//
// When the asset is missing, `getBundle` throws one sentence; `report/write.ts`
// prints it on stderr and the page is "not written" — never a silent fallback and
// never a write outside the requested artifact.
//
// Required LAZILY from `./html/shell.js`: loading the ESLint rule must never pull
// in a bundle read.

import * as fs from "node:fs";
import * as path from "node:path";

import { DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import { BUNDLE_BUILD_SCRIPT, BUNDLE_LAYOUT } from "@md-code/component-uniqueness/constants";

// The React source folder, relative to the package root.
const SOURCE_DIR = path.join(BUNDLE_LAYOUT.report, BUNDLE_LAYOUT.userReport, BUNDLE_LAYOUT.src);

// The prebuilt asset, relative to the package root: the layout is this package's,
// the file name is the `bundleFile` option.
const ASSET_FILE = path.join(
	BUNDLE_LAYOUT.dist,
	BUNDLE_LAYOUT.report,
	BUNDLE_LAYOUT.userReport,
	BUNDLE_LAYOUT.build,
	DEFAULTS.bundleFile,
);

// The React source lives at report/user-report/src. When this module runs from
// the compiled dist/ tree, __dirname is dist/report/user-report/build (four
// levels below the package root); from source it is report/user-report/build
// (three levels). Try both so the asset is found in either layout.
const candidateRoots = [path.resolve(__dirname, "..", "..", "..", ".."), path.resolve(__dirname, "..", "..", "..")];
const PKG_ROOT = candidateRoots.find((root) => fs.existsSync(path.join(root, SOURCE_DIR))) ?? candidateRoots[0];

// The prebuilt asset: beside this module in the compiled tree, or in the
// package's dist/ when running from source.
const PREBUILT_CANDIDATES = [path.join(__dirname, DEFAULTS.bundleFile), path.join(PKG_ROOT, ASSET_FILE)];

/** The published bundle: a string read from disk, or null when no build ran. */
const readPrebuiltBundle = (): string | null => {
	for (const file of PREBUILT_CANDIDATES) {
		try {
			return fs.readFileSync(file, "utf8");
		} catch {
			// Try the next layout.
		}
	}

	return null;
};

let memoryCache: string | null = null;

/**
 * The bundle, read once per process. A missing asset is a sentence the report can
 * print — the page is the only thing that needs it.
 */
const getBundle = (): string => {
	if (memoryCache === null) {
		const prebuilt = readPrebuiltBundle();
		if (prebuilt === null) {
			throw new Error(
				`the overview bundle is missing (expected ${PREBUILT_CANDIDATES.join(" or ")}); run ${BUNDLE_BUILD_SCRIPT}`,
			);
		}
		memoryCache = prebuilt;
	}

	return memoryCache;
};

export { getBundle, readPrebuiltBundle };
