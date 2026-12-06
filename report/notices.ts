"use strict";

// THE NOTICES: everything the run says about the INDEX itself — the build in
// flight and the build that died. A finding is a demand on the code; a notice is
// a caveat about the analysis, so it never travels through the report and never
// carries a verdict.
//
// Every sentence a user reads about the index is written here once, and `rule.ts`
// and `index/worker.ts` only choose WHICH one to say — so the same build is
// described in the same words in the editor and in the CLI.

/** A build is running: the numbers while it has them, the bare sentence when not. */
const indexBuilding = (progress?: { done?: number; total?: number } | null): string => {
	const done = progress?.done ?? 0;
	const total = progress?.total ?? 0;

	return total > 0 ? `index is being built — ${done} of ${total}` : "index is being built";
};

/** The build died: its own words, or the word for a crash that left none. */
const indexBuildFailed = (reason?: string | null): string =>
	`index build failed — ${reason || "unknown error"}; this file is not checked until it is built`;

/** A canon folder whose own ESLint config could not be read: the folder's defect,
 *  named with the folder and the first line ESLint printed — never a stack trace. */
const canonUnreadableConfig = (option: string, folder: string, detail: string): string =>
	`${option} "${folder}": ESLint cannot read the config that applies to it — ${detail}`;

/** A canon folder that names no file at all: the compare would filter the corpus to
 *  nothing and the run would read as a clean workspace. ESLint decides what the
 *  folder holds, so the sentence names the config that answered "nothing". */
const canonNamesNoFile = (folders: readonly string[], option: string): string =>
	`${option} names no file ESLint would lint: ${folders.join(", ")} — the folder's own ESLint config decides which files it lints; fix that config or the folder`;

export { canonNamesNoFile, canonUnreadableConfig, indexBuildFailed, indexBuilding };
