"use strict";

// WHICH FILES A CANON FOLDER HOLDS.
//
// A folder INSIDE the project is answered by the list the run already has: a
// prefix filter over the linted files, with no second linter and no requirement
// that the rule be on there (canon is only parsed, never reported).
//
// A folder OUTSIDE the project is its own lint root: an instance anchored on it
// asks its own ESLint config, and its answer is the canon — or an empty list,
// which the canon plan turns into a config error.
//
// A config ESLint cannot read is the FOLDER's defect, not ours: the throw is
// turned into one `UnreadableConfigError` carrying the folder and the first line
// ESLint said, so the build can name it instead of printing a stack trace.

import * as path from "node:path";

import { lintedUnder, posixOf } from "./linted";

/** The first non-empty line of a failure: the sentence ESLint leads with. */
const firstLineOf = (error: unknown): string => {
	const text = error instanceof Error ? error.message : String(error);
	const line = text.split("\n").find((entry) => entry.trim().length > 0);

	return (line ?? text).trim();
};

/** A canon folder whose own ESLint config could not be read. */
class UnreadableConfigError extends Error {
	/** Absolute POSIX folder whose config failed. */
	readonly folder: string;
	/** The first line ESLint printed about it. */
	readonly detail: string;

	constructor(folder: string, detail: string) {
		super(detail);
		this.name = "UnreadableConfigError";
		this.folder = folder;
		this.detail = detail;
	}
}

/** Is `dir` the root itself or a folder below it? */
const isInside = (root: string, dir: string): boolean => {
	const rel = path.relative(root, dir);

	return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/**
 * The files of one canon folder, absolute POSIX: the scope's own files under it
 * when it lives inside `cwd`, the folder's own lint answer when it does not.
 */
const canonFilesOf = async (options: {
	cwd: string;
	folder: string;
	linted: readonly string[];
}): Promise<string[]> => {
	const { cwd, folder, linted } = options;
	const dir = path.resolve(folder);
	if (isInside(cwd, dir)) {
		const own = posixOf(dir);

		return linted.filter((file) => file.startsWith(`${own}/`));
	}
	try {
		return await lintedUnder(dir);
	} catch (error) {
		throw new UnreadableConfigError(posixOf(dir), firstLineOf(error));
	}
};

export { canonFilesOf, isInside, UnreadableConfigError };
