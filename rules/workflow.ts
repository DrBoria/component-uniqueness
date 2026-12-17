"use strict";

// THE WORKFLOW — the product's pipeline: normalized data → filter → match →
// decision-maker → report. The workflow moved here from `rules/index.ts`
// byte for byte.

import type { RuleReport } from "@md-code/eslint-plugin/report/cli";
import type { IndexedScope, StoredEntity } from "@md-code/eslint-plugin/index/worker";
import { readEntities } from "@md-code/eslint-plugin/index/worker";

import type { DEFAULTS } from "@md-code/component-uniqueness/config/defaults";
import { scoringOf } from "@md-code/component-uniqueness/config/defaults";
import { RULE_ID } from "@md-code/component-uniqueness/constants";
import { normalizeFolders } from "@md-code/component-uniqueness/config/paths";
import { decisionsOf } from "@md-code/component-uniqueness/decision-maker";
import { corpusOf, filterOf } from "@md-code/component-uniqueness/filter/index";
import { matchPairs } from "@md-code/component-uniqueness/matcher/index";
import type { NormalizedComponent, NormalizedFileData } from "@md-code/component-uniqueness/normalizer/record";
import { groupMatches, matchesOfDecisions, writePage } from "@md-code/component-uniqueness/report/index";

/**
 * One stored row back to the component the pipeline reads: the form the
 * normalizer answered (which carries NO `id`, `path` or `sourceFile`) with all
 * three rebuilt here from the path the index stores — THE ONE producer of them,
 * so the pair side keeps the fields it has today. `null` when the row carries a
 * shape this build cannot read as a component.
 */
const componentOf = (path: string, row: StoredEntity): NormalizedComponent & { readonly id: string; readonly path: string; readonly sourceFile: string } | null => {
	const form = row.form;
	if (typeof form !== "object" || form === null) return null;
	const record = form as NormalizedComponent;
	if (typeof record.name !== "string") return null;

	return { ...record, id: `${path}#${record.line}`, path, sourceFile: path };
};

/**
 * The workflow: normalized data → filter → match → decision-maker → report.
 * The filter answers every rejection BEFORE a pair is matched; the matchers
 * only say what was compared; the decision-maker turns the engine's answer
 * into a verdict; the report groups, folds and writes the page.
 */
export const workflow = (indexed: IndexedScope, config: typeof DEFAULTS): RuleReport => {
		// ONE FOLDER FORM: the same normalised list `files()` indexed is the one
		// the filter and the pair join compare a root-relative path against.
		const folders = normalizeFolders(config.componentsFolder, indexed.root);

		// The product's normalized data, read back through the stored entity rows
		// — every file's rows as the pass carries them, this run's answer or an
		// earlier run's. Nothing here opens a program: the worker owns it, and the
		// normalizer answered each component as a pure function of the file.
		const files: NormalizedFileData[] = [];
		for (const [path, rows] of readEntities(indexed, RULE_ID)) {
			const components = rows.map((row) => componentOf(path, row)).filter((component): component is NonNullable<ReturnType<typeof componentOf>> => component !== null);
			files.push({ path, components });
		}

		// ── THE FILTER: the whole rejection step, before any matcher ──
		const corpus = corpusOf(files, folders, indexed.root);
		const filtered = filterOf(corpus, { componentsFolder: folders, knownDuplicates: config.knownDuplicates });

		// ── THE MATCH: the six groups as one observation list per kept pair ──
		const matched = matchPairs(filtered.kept, config.genericTagPartial);

		// ── THE DECISION-MAKER: one verdict per pair, the engine's cut applied ──
		const matches = decisionsOf(matched, { scoring: scoringOf(config) });

		// ── THE REPORT: groups fold their pairs into one row, the rest report ──
		const reportable = new Set(files.map((file) => file.path));
		const components = new Map(corpus.components.map((component) => [`${component.path}#${component.name}`, component]));
		const { groups, matches: groupMessages, foldedIds } = groupMatches({
			matches,
			components,
			reportable,
			statementFile: undefined,
			groupMinMembers: config.groupMinMembers,
		});
		const keptMatches = matchesOfDecisions(matches, foldedIds);

		// THE PAGE DRAWS THE PAIRS THE LINTER CAN REPORT. The canon count and the
		// application count are the corpus split the filter made, not a second count.
		const canonCount = corpus.components.filter((component) => component.canonical).length;
		writePage(
			{
				root: indexed.root,
				files: files.length,
				canonCount,
				appCount: corpus.components.length - canonCount,
				matches,
				dropped: filtered.dropped,
				groups,
				components: corpus.components,
			},
			config.overviewPath,
		);

		return { matches: [...keptMatches, ...groupMessages] };
	};
