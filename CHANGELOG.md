# Changelog

All notable changes to `@md-code/component-uniqueness` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-12-23

### Fixed

- Report links are oriented to the pair's own record order and sorted by (left line, right
  line); report `groupId` only references an existing `data.groups` entry.

### Changed

- Decision-maker class grouping is one pass; matcher structure alignment and report tag
  collection use single-pass loops; component-uniqueness Map/loop hot spots were indexed.

## [0.3.8] - 2026-12-22

### Fixed

- Re-released against `@md-code/eslint-plugin` `^0.0.4` so fresh installs receive the
  corrected published manifest (`@md-code/utils` `^0.0.5`, no workspace protocol).

## [0.3.7] - 2026-12-22

### Fixed

- Restored canonical `componentsFolder` option: pairs are oriented app → canon, inner/outer layers are respected, and folders outside the lint root are scanned.
- Restored `tsconfig` option and made `reportHtmlPath` explicitly opt-in (accepts `false`).
- README rewritten for `cuPlugin` + `createEslintPlugin`/`createSagaRule` wiring and current options.
- Shared shell fixes included: ESLint `ConfigArray` scope, default settings and opt-in HTML report (`@md-code/eslint-plugin` `^0.0.3`).

## [0.3.6] - 2026-12-22

### Changed

- Analyzer architecture and report updates; framework criteria are emitted under their parent component in canonical order.
- `@md-code/components` `^0.0.5`, `@md-code/utils` `^0.0.5`, new `@md-code/eslint-plugin` `^0.0.2` dependency; peer `@md-code/sections` `^0.0.6`.

## [0.3.5] - 2026-12-06

### Changed

- Peer range `eslint` `>=8.40.0` → `>=9.30.0`: the canon folders are read through ESLint itself (`new ESLint({ cwd }).lintFiles([dir])` in `dist/scope/linted.js`), so a consumer repo whose config uses flat-config `basePath` fails with `Unexpected key "basePath" found` on anything older than ESLint 9.30 (`@eslint/config-array` 0.21).

## [0.3.4] - 2026-12-06

### Changed

- `@md-code/utils` `^0.0.4`, `@md-code/sections` `^0.0.5`.

## [0.3.3] - 2026-11-29

### Changed

- `@md-code/utils` `^0.0.3` (the Windows `EPERM` fix in the file index), `@md-code/sections` `^0.0.4`.
## [0.3.2] - 2026-11-29

### Added

- Evidence mass: a match carries the weight it matched on, and the report's column-merge law
  groups rows by that evidence instead of by kind name.
- Report filters and pagination; the summary and the tables stay in sync with the active filter.
- Index record values are stamped with the stat of the content they were computed from
  (mtime, size, hash), so a value written by an older run is re-parsed once.

### Changed

- The report UI is now a section from `@md-code/sections` and its atoms are components from
  `@md-code/components`: this package keeps the data payload, the routes and the vocabulary.
- Report screens render on the design system's components; one `zIndex` contract, the CSS laws
  moved into `architecture.yaml`.
- Import specifiers no longer carry the `.js` extension.
- The README is written as a standalone npm module (`pnpm add -D`) and is tested against the
  built package.
- The runtime `typescript` range is `^5.5.0`, matching `@md-code/entities-uniqueness`.

### Fixed

- Per-name hover narrowing; values whose text differs are unique (browser-verified).

## [0.3.0] - 2026-11-24

### Added

- `normalize/style-resolver` resolves class styles when normalising components.

### Changed

- Report theme, tokens and palette are now sourced from the shared internal
  `@md-code/report-shared` module.
