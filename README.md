# @md-code/component-uniqueness

An ESLint rule that finds application components duplicating a canonical component from your
shared folders — by structure, styles, behavior, accessibility and framework profile, not by
name.

```mermaid
flowchart LR
    A["canonical folders"] --> I[("components.sqlite")]
    B["app code"] --> I
    I --> M["match<br/>structure · styles · behavior · a11y · framework · name"]
    M --> F["filters<br/>usages · same import · known pairs"]
    F --> R["findings"]
```

Structure is compared as rendered HTML with the CSS your classes resolve to, so two
differently written components with the same markup and styles match. Each category is scored
independently, the weighted scores are summed with the confidence of the evidence into one
score in `[0, 1]`, and a pair is a finding when that score reaches `decision.threshold`. The
severity of every message is the severity the consumer configures for the rule — the rule has
no severity of its own.

## Install

```sh
pnpm add -D @md-code/component-uniqueness
```

`eslint >=8.40.0` is a peer dependency; `@md-code/utils` (the shared file, chunk, memory,
sqlite and scoring helpers) is installed with the package; `@md-code/sections` is an optional
peer, needed only for the HTML page (`overviewPath`). Node `>=22.13.0`.

## Use it

The tool's only interface is the rule: one object option, no CLI, no flags, no files read
from beside the config. The output is the standard ESLint output — nothing else is written
to `stdout` or `stderr`.

```js
// eslint.config.js
const components = require("@md-code/component-uniqueness").plugin;

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code-components": components },
		rules: {
			"md-code-components/component-uniqueness": [
				"error",
				{
					componentsFolder: ["src/ui/atoms", "src/ui/molecules"],
					overviewPath: "reports/component-overview.html",
				},
			],
		},
	},
];
```

The rule id is `md-code-components/component-uniqueness`. `plugin` is the whole ESLint
plugin; `rule` is the same object without the plugin wrapper, and
`@md-code/component-uniqueness/rule` exports it on its own. The lint root is the directory
ESLint runs in.

`componentsFolder` is ordered: a component inside one folder may only duplicate a component
in a **higher** layer, so `molecules` is compared with `atoms` and not the other way round.
A component that renders the canonical one is a usage, not a duplicate, and is dropped.

### Files outside the lint root

A folder may leave the project (`componentsFolder: ["../../packages/components/atoms"]`).
It is then a lint root of its own: the ESLint config that applies to it decides which files
it holds, so the `ignores` of that config apply there too. Every path — in the index, in the
page and in a message — is spelled relative to the lint root
(`../../packages/components/atoms/Loading/index.tsx`); no absolute machine path is ever
printed. A canonical folder that names no file is a configuration error, not a clean run:
the build fails and every file gets `indexFailed` naming the folder.

Two components of the canonical folders are compared with each other too: a canonical
component that repeats another one is a finding, whoever owns the folders.

### What it reports

| Message id          | Text                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `duplicate`         | `` `X` repeats `Y` — score 0.41 (structure 0.81, styles 0.57, behavior 0.00, accessibility 0.00, framework 0.04, name 0.00) ``        |
| `duplicatedPart`    | `` `X` repeats a block of `Y` — score 0.4x (…) `` — a block of a component repeats a canonical body                                      |
| `groupOfDuplicates` | `Group of duplicates:` followed by one block per pair of files — the format is below                                                    |
| `indexBuilding`     | `index is being built — N of M` (or `index is being built` while the scope is still unknown)                                            |
| `indexFailed`       | `index build failed — <reason>; this file is not checked until it is built`                                                             |

A pair is reported once, on the first line of the application component. When both sides
only use a declaration they share — a child component, an import — it was removed from both
before the comparison, and the sentence says so:
`… — compared without shared usage: EmbedderInfo, OpenAICompatibleEmbedder`. When nothing
but that shared usage was left to compare, the pair is not a finding at all.

A score is printed as a plain number with two decimals and the six category scores that
produced it — never a percentage.

### A group is one message

Three or more owners of one duplicate (`groupMinMembers`) are one finding: one multi-line
message, filed once. A pair folded into a group prints nothing of its own.

```text
    1:1  error  Group of duplicates:
    ../../packages/components/atoms/Loading/index.tsx ↔ ../../packages/components/molecules/Badge/index.tsx
      Name — Loader index.tsx:20 ↔ index.tsx:40
    ../../packages/components/atoms/Loading/index.tsx ↔ ../../packages/components/molecules/Button/index.tsx
    md-code-components/component-uniqueness
```

One block per pair of files (`fileA ↔ fileB`); under it, one line per category that has
correspondences, made of the ones the page draws as lines between the two sides:
`name file:line ↔ file:line`. The first file of a block is the anchor of the group — the
canonical component the others duplicate — the same one the page keeps on the left.

ESLint attaches a message only to a file it visits, so where the message is filed follows
one rule: at the anchor when the linter visits it, else at the first member it does visit,
else — every member in a canonical folder outside the lint root — at the first linted file of
the run in sorted order. The text always names every member with its own path.

## Options

`SCHEMA` is built from `DEFAULTS`, so the table is the schema: an unknown key is a
configuration error (`additionalProperties: false`), not an alias for something else. A
nested object deep-merges over the defaults — one rule weight is enough to override, the rest
of the category survives. Which files are read is not among these keys: the index is what
the ESLint config scopes to this rule (`files` / `ignores`) plus `componentsFolder`.

| Option                | Default                                                                        | What it changes                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `categories`          | `structure 0.4, styles 0.15, behavior 0.15, accessibility 0.1, framework 0.1, name 0.1`, each with its rules | The six categories of the verdict: the weight of each, and what one agreement of each rule is worth (`scoreWeight`, `evidenceWeight`). |
| `confidence`          | `{ alpha: 1, beta: 1, m: 5, penaltyExponent: 1, decay: 0.5 }`                   | How agreement turns into confidence: small evidence is trusted less than a large one.                             |
| `decision`            | `{ threshold: 0.41 }`                                                          | The one cut: a pair is a finding when its score reaches it.                                                     |
| `genericTagPartial`   | `0.5`                                                                          | What a partial tag agreement is worth between two different generic containers (`div` vs `section`).              |
| `groupMinMembers`     | `3`                                                                            | How many owners of one duplicate make a group. Two is the floor: two components are an ordinary pair.            |
| `componentsFolder`    | `[]`                                                                           | The canonical folders, outermost layer first; a folder may leave the lint root (`../../packages/components`).   |
| `knownDuplicates`     | `[]`                                                                           | Globs naming file sets whose duplication is known by construction. An app file matching one entry and a canonical file matching a **different** entry excuse each other; every other pair is still reported. |
| `framework`           | `"react"`                                                                      | Which playground parses a file; one of `react`, `angular`, `vue` (schema `enum`).                                 |
| `styleSystem`         | `"tailwind"`                                                                   | How class names become CSS; one of `tailwind`, `scss`, `styled-components` (schema `enum`).                      |
| `tsconfig`            | `null`                                                                         | The project used to resolve imports; `null` is ts-morph's default.                                              |
| `overviewPath`        | `false`                                                                        | **Off by default — no page is written.** A path writes the interactive page there.                               |
| `indexPath`           | `node_modules/.cache/md-code/component-uniqueness`                              | The folder the index is stored in, relative to the lint root.                                                   |
| `indexFile`           | `components.sqlite`                                                             | The index's file name inside `indexPath`.                                                                        |
| `bundleFile`          | `bundle.prebuilt.js`                                                            | The file name of the prebuilt page bundle inside the package's own build folder.                                 |
| `progress`            | `true`                                                                         | Accepted; the rule writes nothing to the streams, so it changes no output.                                       |
| `memory`              | `{ budgetMb: 512, chunkFiles: 50 }`                                             | The heap the build plans for, and how many files one transaction takes.                                         |
| `builderLivenessMs`   | `1800000`                                                                      | How old a builder's heartbeat may get before a waiter treats the build as dead and starts its own.              |

An unknown category or rule id inside `categories` is a configuration error too, never a
silently ignored weight.

## Where the index and the report live

- **The index** — `indexPath` / `indexFile`, by default
  `node_modules/.cache/md-code/component-uniqueness/components.sqlite`: one SQLite file
  holding the manifest (mtime and size per file), the parsed components, the blocking keys
  that decide which pairs are worth comparing, the pairs, the findings and the groups. It is
  a cache: deleting it costs one build and changes no verdict.
- **The page** — `overviewPath`, **off by default**: name a path and the same run is written as
  an interactive HTML page. Nothing else is written — no catalog, no folder of files.

Nothing is written by the rule itself. Linting a file either reads findings the build stored,
or compares that one file's buffer against the stored facts.

## How the run happens

1. **Scope** — the files ESLint lints for this rule plus the canonical folders: the set is the
   config's `files` / `ignores`, never an option of the tool.
2. **Normalize** — a file at a time, in `memory.chunkFiles` chunks, one transaction per chunk;
   a heartbeat goes to `meta`, heap pressure is watched against `memory.budgetMb`.
3. **Compare** — candidate × canonical, blocked by shared feature keys, then the six matchers
   and the engine's one verdict.
4. **Filter** — usages, same-import copies, declared known duplicates; one finding per pair.
5. **Report** — the groups, the findings, then the page.

The build runs **once per process, from the rule**, through a worker thread:

- **In the ESLint CLI** the rule waits for the build and reports what it stored.
- **In an editor** the rule never waits: the first files see `index is being built — N of M`
  (or `index build failed — …`), and a cold or stale index is rebuilt in the background while
  the editor stays responsive.

## In VS Code

- Findings follow the **buffer**: an edit shows or clears a finding before the file is saved.
- `"eslint.quiet": true` hides warnings — turn the rule down to `warn` deliberately if that is
  what you want hidden.
- Nothing outside the package is required: the index is per project directory, and the build is
  the same code path the CLI takes.

## The page

- **Summary, By folder, Findings** — what the run concluded, where, and one row per finding:
  a pair is one row, a group is one row with the badge `Group of duplicates`.
- **A row opens two sides, never more** — the local component on the left and one canonical
  component on the right, with the code of both and a line between every compared member.
  Category tabs (`Structure`, `Styles`, `Behavior`, `Accessibility`, `Framework`, `Name`)
  switch which lines are drawn.
- **A group has tabs** — under `other:` one tab per other member (`A = B`, `A = C`,
  `A = D`). A tab changes the right side only; the left side, the badge and the selected
  row stay. A group always has two or more tabs; two components are an ordinary pair and
  have none.
- **CLI Output** — under the code, the message ESLint printed for this finding, byte for
  byte; a group's message stays multi-line.

The page is built from what the run decided: the count of rows is the count of the rule's
messages, and the file, line and score of a row are those of its message.

## Scripts

| Script        | Runs                                                     |
| ------------- | -------------------------------------------------------- |
| `build`       | `clean` → `tsc -p tsconfig.json` → `prebuild:report`      |
| `typecheck`   | `tsc -p tsconfig.json --noEmit`                           |
| `test`        | `vitest run`                                              |
| `lint`        | `eslint .`                                                |
| `format`      | Prettier over the package's `ts/tsx/js/jsx/css/json`       |
| `clean`       | Removes `dist/`                                           |

## Package layout

```
index.ts            the barrel: plugin, rule, rules
rule.ts             what this rule hands to the shared shell: the finding ids, how the options
                    resolve, what the index answers for a file (createRule builds the ESLint rule)
findings.ts         finding rows and their sentences (one renderer for both paths)
corpus.ts           the walk, the per-file parse, the blocking keys
config/defaults.ts  DEFAULTS, and SCHEMA built from it; the evidence rubric
config/paths.ts     folders, layers, framework/style-system names
index/options.ts    resolveOptions: the options resolved once per process
index/store.ts      the DDL and the SQL functions
index/workflow.ts   ensure, findingsFor, findingsLive, comparePairs
index/worker.ts     the worker entry, the phases, build
decision-maker.ts   the pairing, the kind of a pair and the one sentence of a pair
filter/             usages, same-import copies, known duplicates
matcher/            per-category similarity
normalize/          DOM and CSS normalization
playgrounds/        the React/Angular/Vue and stylesheet parsers
rule.ts             what this rule hands to the shared shell: the finding ids, how the options
                    resolve, what the index answers for a file (createRule builds the ESLint rule)
@md-code/eslint-plugin  the shared ESLint shell of every md-code rule, imported: which files
                    ESLint lints for this rule and what a canon folder holds (scope), the option
                    schema and merge, the rule shell with the one failure handler, the cold-build
                    progress line
report/             the page and its data layer; group-message.ts builds a group's message
```

## License

Apache License 2.0 — see [LICENSE](./LICENSE).
