"use strict";

// CANON FOLDERS, ANSWERED BY ESLINT TOO.
//
// A folder inside the project is a prefix of the scope the build already has; a
// folder outside it is its own lint root and is asked its own config. Both
// answers come from `scope/`, once per folder per build.
//
// A folder ESLint would lint NO file of is a config error, not a clean
// workspace: the compare would filter the corpus to nothing and the run would
// read as "no duplicates". A folder whose own config ESLint cannot read is the
// same kind of error, said in the folder's own words. The plan collects both so
// the worker can fail with one precise sentence.

import * as path from "node:path";

import { canonicalRoot, relPosix } from "@md-code/utils/fs";

import { canonUnreadableConfig } from "@md-code/component-uniqueness/report/notices";
import { canonFilesOf, isInside, UnreadableConfigError } from "@md-code/component-uniqueness/scope/canon";
import type { ScopeEntry } from "@md-code/component-uniqueness/scope/index";
import { statOf } from "@md-code/component-uniqueness/scope/rules";

import type { Options } from "./options";

/** What the configured canon folders hold, and which of them hold nothing. */
type CanonPlan = {
	/** Every resolved canon file, absolute POSIX: what the index's fingerprint reads. */
	readonly files: readonly string[];
	/** Absolute POSIX files of the folders that are their own lint root. */
	readonly outside: readonly string[];
	/** The configured folders ESLint lints no file of, as configured. */
	readonly missing: readonly string[];
};

/** The files a folder answers for, or the folder's own config error, said once. */
const filesOf = async (options: {
	root: string;
	folder: string;
	configured: string;
	linted: readonly string[];
}): Promise<string[]> => {
	const { root, folder, configured, linted } = options;
	try {
		return await canonFilesOf({ cwd: root, folder, linted });
	} catch (error) {
		if (error instanceof UnreadableConfigError) {
			throw new Error(canonUnreadableConfig("componentsFolder", configured, error.detail));
		}
		throw error;
	}
};

/**
 * One answer per configured folder: its files (from the scope, or from its own
 * lint root) and whether it names a file at all.
 */
const canonPlanOf = async (options: Options, linted: readonly string[]): Promise<CanonPlan> => {
	const outside: string[] = [];
	const missing: string[] = [];
	const resolved = new Set<string>();
	for (const configured of options.componentsFolder) {
		const dir = canonicalRoot(path.resolve(options.root, configured));
		const files = await filesOf({ root: options.root, folder: dir, configured, linted });
		if (files.length === 0) {
			missing.push(configured);
			continue;
		}
		if (!isInside(options.root, dir)) outside.push(...files);
		for (const file of files) resolved.add(file);
	}

	return {
		files: [...resolved].sort((left, right) => left.localeCompare(right)),
		outside: [...new Set(outside)].sort((left, right) => left.localeCompare(right)),
		missing,
	};
};

/**
 * The canon plan's files as manifest entries: a file outside the lint root gets
 * the same root-relative POSIX spelling as one inside it.
 */
const canonEntriesOf = async (files: readonly string[], root: string): Promise<ScopeEntry[]> => {
	const entries: ScopeEntry[] = [];
	for (const file of files) {
		const stat = await statOf(file);
		if (stat === undefined) continue;
		entries.push({ path: relPosix(root, file), mtimeMs: stat.mtimeMs, size: stat.size });
	}

	return entries;
};

export { canonEntriesOf, canonPlanOf, type CanonPlan };
