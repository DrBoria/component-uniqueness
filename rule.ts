"use strict";

// THE RULE. One file in, at most a handful of findings out: either the ones the
// index already stored for it (the CLI path, after the build it waits for) or the
// live comparison of this file's text against the facts on disk (the editor path,
// which never waits). Building the index is `ensure`'s job and it happens once per
// process; the rule never parses the whole project itself.
//
// The rule resolves its options ONCE per process (`index/options`): the worker
// receives THAT resolved object and never re-defaults it.

import { canonicalRoot, relativePathOf } from "@md-code/utils/fs";
import { isCliEntry } from "@md-code/utils/process";
import { installFailureHandler } from "@md-code/utils/errors";

import { DEFAULTS, SCHEMA } from "@md-code/component-uniqueness/config/defaults";
import type { ComponentUniquenessOptions } from "@md-code/component-uniqueness/config/defaults";
import { ESLINT_SCRIPT, PLUGIN, STATE, TOOL } from "@md-code/component-uniqueness/constants";
import { resolveOptions } from "@md-code/component-uniqueness/index/options";
import type { Options } from "@md-code/component-uniqueness/index/options";
import { ensure, findingsFor, findingsLive } from "@md-code/component-uniqueness/index/workflow";
import type { EnsureOutcome } from "@md-code/component-uniqueness/index/workflow";
import { indexBuildFailed, indexBuilding } from "@md-code/component-uniqueness/report/notices";

/** The part of ESLint's `RuleContext` this rule uses — nothing else is touched. */
type Location = { line: number; column: number };

// The one global failure handler of this workspace is installed as soon as the
// plugin loads: anything that escapes the rule ends in one announced line.
installFailureHandler();

type Context = {
	options: readonly unknown[];
	cwd?: string;
	filename: string;
	physicalFilename?: string;
	sourceCode?: { text: string };
	getSourceCode(): { text: string };
	report(descriptor: {
		loc: { start: Location; end: Location };
		messageId: string;
		data?: Record<string, string>;
	}): void;
};

/** What the rule says instead of a finding when the index is not ready to answer. */
const unreadyNotice = (outcome: EnsureOutcome): { messageId: string; data: Record<string, string> } => {
	if (outcome.state === STATE.Building) return { messageId: "indexBuilding", data: { progress: indexBuilding(outcome.progress ?? null) } };

	return { messageId: "indexFailed", data: { reason: indexBuildFailed(outcome.message ?? null) } };
};

type Descriptor = { line: number; column: number; endLine: number; endColumn: number; messageId: string; data?: Record<string, string> };

const reportAll = (context: Context, findings: readonly Descriptor[]): void => {
	for (const finding of findings)
		context.report({
			loc: {
				start: { line: finding.line, column: finding.column },
				end: { line: finding.endLine, column: finding.endColumn },
			},
			messageId: finding.messageId,
			data: finding.data,
		});
};

const meta = {
	type: "problem" as const,
	docs: {
		description:
			"Component-uniqueness: an application component that duplicates a canonical component from the shared folders.",
	},
	schema: [SCHEMA],
	messages: {
		// One message id per KIND: the verdict's geometry, never its loudness.
		duplicate: "{{reason}}",
		duplicatedPart: "{{reason}}",
		groupOfDuplicates: "{{reason}}",
		indexBuilding: "{{progress}}",
		indexFailed: "{{reason}}",
	},
	defaultOptions: [DEFAULTS],
};

// ONE resolution per process: the same raw options yield the same resolved object.
let cachedKey = "";
let cachedOptions: Options | null = null;

const optionsFor = (raw: unknown, root: string): Options => {
	const key = `${root}\u0000${JSON.stringify(raw ?? {})}`;
	if (cachedOptions === null || cachedKey !== key) {
		const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as ComponentUniquenessOptions) : {};
		cachedOptions = resolveOptions({ ...given, root });
		cachedKey = key;
	}

	return cachedOptions;
};

/** The rule body: one rule id, one severity — the one the config gives it. */
const create = (context: Context) => {
	const root = canonicalRoot(context.cwd ?? process.cwd());
	const filename = canonicalRoot(context.physicalFilename ?? context.filename);
	// A file OUTSIDE the lint root is processed like one inside it: one
	// root-relative POSIX spelling, and its findings print in that file.
	const rel = relativePathOf(root, filename);
	const options = optionsFor(context.options[0], root);
	const outcome = ensure(options);
	if (outcome.state !== STATE.Ready) {
		const notice = unreadyNotice(outcome);

		return {
			"Program:exit"(node: { loc?: { start?: { line?: number } } } | undefined) {
				const line = node?.loc?.start?.line ?? 1;
				context.report({
					loc: { start: { line, column: 0 }, end: { line, column: 0 } },
					messageId: notice.messageId,
					data: notice.data,
				});
			},
		};
	}
	const db = outcome.db;
	if (db === undefined) return {};

	return {
		"Program:exit"() {
			const text = context.sourceCode?.text ?? context.getSourceCode().text;
			const findings = isCliEntry(process.argv[1], ESLINT_SCRIPT)
				? findingsFor(db, rel)
				: findingsLive(options, db, rel, text);
			reportAll(context, findings);
		},
	};
};

const rule = { meta, create };
const rules = { [TOOL]: rule };

const plugin = {
	meta: { name: PLUGIN },
	rules,
};

export { plugin, rule, rules };
export type { ComponentUniquenessOptions, Context };
