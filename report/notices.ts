"use strict";

// THE NOTICES: everything the run says about the INDEX itself — the path it was
// given, the build in flight, the build that died, the lib registry that ran out
// of its budget. A finding is a demand on the code; a notice is a caveat about the
// analysis, so it never travels through the report and never carries a verdict.
//
// Every sentence a user reads about the index is written here once, and `rule.ts`,
// `index/workflow.ts`, `index/worker.ts` and `lib-registry.ts` only choose WHICH
// one to say — so the same build is described in the same words in the editor, in
// the CLI and on stderr.

/** A build is running: the numbers while it has them, the bare sentence when not. */
const indexBuilding = (progress?: { done?: number; total?: number } | null): string => {
	const done = progress?.done ?? 0;
	const total = progress?.total ?? 0;

	return total > 0 ? `index is being built — ${done} of ${total}` : "index is being built";
};

/** The build died: its own words, or the word for a crash that left none. */
const indexBuildFailed = (reason?: string | null): string =>
	`index build failed — ${reason || "unknown error"}; this file is not checked until it is built`;

/** The first line of a build: what the walk found, and how much of it is new. */
const indexScope = (files: number, toParse: number): string => `index: ${files} file(s) in scope, ${toParse} to parse`;

/** The line a finished build leaves on stderr: what it read, what it wrote, where. */
const indexRunSummary = (run: { files: number; components: number; pairs: number; catalog: string }): string =>
	`index: ${run.files} file(s), ${run.components} component(s), ${run.pairs} pair(s); catalog → ${run.catalog}`;

/** The dependency inventory stopped at its parse budget; the next lint continues. */
const libRegistryBudget = (path: string): string =>
	`[lib-registry] budget exhausted for ${path}, remaining libs will be parsed on the next lint`;

export {
	indexBuildFailed,
	indexBuilding,
	indexRunSummary,
	indexScope,
	libRegistryBudget,
};
