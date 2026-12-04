# @md-code/component-uniqueness

An ESLint rule that finds application components duplicating a canonical component from your
shared folders — by structure, styles, behavior, accessibility and framework profile, not by
name.

```mermaid
flowchart LR
    A["canonical folders"] --> I[("components.sqlite")]
    B["app code"] --> I
    I --> M["match<br/>structure · styles · behavior · a11y · framework · name"]
    M --> F["filters<br/>usages · child elements · no structure · same import"]
    F --> R["findings"]
```

Structure is compared as rendered HTML with the CSS your classes resolve to, so two
differently written components with the same markup and styles match. Each signal is scored
independently and weighted into one confidence in `[0, 1]`; the confidence is cut into two
ESLint **severity** tiers: `error` is a copy, `warn` is "worth a look".

## Install

```sh
pnpm add -D @md-code/component-uniqueness
```

`eslint >=8.40.0` is a peer dependency; `@md-code/utils` (the shared file, chunk, memory and
sqlite helpers) is installed with the package. Node `>=22.13.0`.

## Use it

The tool's only interface is the rule: one object option, no CLI, no flags, no files read
from beside the config.

```js
// eslint.config.js
const components = require("@md-code/component-uniqueness").plugin;

module.exports = [
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { "md-code-components": components },
		rules: {
			"md-code-components/component-uniqueness": ["error", { componentsFolder: ["src/ui/atoms", "src/ui/molecules"] }],
		},
	},
];
```

`componentsFolder` is ordered: a component inside one folder may only duplicate a component
in a **higher** layer, so `molecules` is compared with `atoms` and not the other way round.
A component that renders the canonical one is a usage, not a duplicate, and is dropped.

### What it reports

| messageId            | Fires when                                                                  |
| -------------------- | --------------------------------------------------------------------------- |
| `duplicateComponent` | This component copies a canonical one — `Component "X" duplicates the canonical "Y" (confidence 0.52 (name 0.00, structure 1.00, …)).` |
| `indexBuilding`      | The index for this workspace is still being built — `index is being built — N of M` |
| `indexFailed`        | The build failed — `index build failed — <reason>; this file is not checked until it is built` |

The severity of a finding is the severity of the rule in the config: how loud a diagnostic is
is the consumer's choice, never a second rule id.

## Options

`SCHEMA` is built from `DEFAULTS`, so the table is the schema: an unknown key is a
configuration error (`additionalProperties: false`), not an alias for something else.

| Option             | Default                                                                  | What it changes                                                                 |
| ------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `componentsFolder` | `[]`                                                                     | The canonical folders, lowest layer first                                        |
| `framework`        | `"react"`                                                                | Which playground parses a file; one of `react`, `angular`, `vue` (schema `enum`)  |
| `styleSystem`      | `"tailwind"`                                                             | How class names become CSS; one of `tailwind`, `scss`, `styled-components`        |
| `tsconfig`         | `null`                                                                   | The project used to resolve imports when the file's own is not enough            |
| `weights`          | `name 0.1, structure 0.4, styles 0.15, behavior 0.15, a11y 0.1, framework 0.1` | How much each signal counts in the confidence                                |
| `thresholds`       | `{ error: 0.4, warn: 0.2 }`                                              | Confidence cut-offs: `>= error` is a copy, `>= warn` is worth a look             |
| `overviewPath`     | `false`                                                                  | **Off by default — no page is written.** A path writes the interactive page there when the build ends |
| `memory`           | `{ budgetMb: 512, chunkFiles: 50 }`                                       | The heap the build plans for, and how many files one transaction takes           |
| `memoryWatchSteps`  | `[0.7, 0.8, 0.9]` | The heap fractions a run reports as it grows; the shared watchdog answers which steps a measurement crossed |
| `builderLivenessMs` | `1800000` | How old a builder's heartbeat may get before a waiter treats the build as dead and starts its own |
| `progress`         | `true`                                                                   | Progress lines on stderr while the build runs                                    |

## Where the index and the report live

- **The index** — `node_modules/.cache/md-code/component-uniqueness/components.sqlite`, one
  SQLite file: `manifest` (mtime
  and size per file), `facts` (one parsed component per row, keyed by path),
  `components_features` (the blocking keys that decide which pairs are worth comparing),
  `components_pairs`, `components_findings` (one rendered finding per line) and `meta`
  (`state`, `progress`, `heartbeat`, `builtAt`, `fingerprint`). It is a cache: deleting it
  costs one build and changes no verdict.
- **The catalog** — `reports/component-catalog.json`: the pairs, the dropped
  pairs, the missing-component clusters, the numbers of the run. Written by the build.
- **The page** — `overviewPath`, **off by default**: name a path and the same run is written as
  an interactive HTML page.

Nothing is written by the rule itself. Linting a file either reads findings the build stored,
or compares that one file's buffer against the stored facts.

## How the run happens

1. **Scope** — the files ESLint lints for this rule: the set is the config's
   `files` / `ignores`, never an option of the tool.
2. **Normalize** — a file at a time, in `memory.chunkFiles` chunks, one transaction per chunk;
   progress and a heartbeat go to `meta`, heap pressure is watched against `memory.budgetMb`.
3. **Compare** — candidate × canonical, blocked by shared feature keys, then `matchSignals`
   (which prunes) and `decide` (which tiers).
4. **Filter** — usages, child elements, pairs with no structure, same-import copies; one
   finding per pair; at most two "worth a look" canons per candidate; the rest become
   missing-component clusters.
5. **Report** — findings into `components_findings`, then the catalog and the page.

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
rule.ts             the rule: meta, schema, defaults, create
findings.ts         finding rows and their sentences (one renderer for both paths)
corpus.ts           the walk, the per-file parse, the blocking keys
config/defaults.ts  DEFAULTS, and SCHEMA built from it
config/paths.ts     folders, layers, globs, framework/style-system names
index/store.ts      the DDL and the SQL functions
index/workflow.ts   resolveOptions, ensure, findingsFor, findingsLive, comparePairs
index/worker.ts     the worker entry, the phases, build
filter/             the four filters and the missing-component clusters
matcher/            per-signal similarity
normalize/          DOM and CSS normalization
playgrounds/        the React/tailwind parsers
report/             the catalog page and its data layer
```

## License

Apache License 2.0 — see [LICENSE](./LICENSE).

## Recent changes

- The pair engine is ONE entry (`lanes`): a snapshot mode and the link-table board are
  composed from the shared section helpers (`snapshotLanes` from
  `@md-code/sections/report/pair-snapshot` + `buildPairBoard`) — this package keeps no
  copy of the snapshot wrapper.
- The Styles tab draws each property lane along its own row through the resolved CSS and
  match; a one-sided property reaches the code on both sides in the empty line under its
  wrapper, and a two-sided one is a plain correspondence with no empty end.
- `overviewPath` is **off by default**; name a path to write the page.
