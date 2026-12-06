# outside-canon

What this sheet proves: a canon folder that is not under the lint root is its own
ESLint root.

`project/` and `shared/` are two folders with two configs. `project/a.tsx`
duplicates `shared/b.tsx`, and `project/eslint.config.cjs` names
`componentsFolder: ["../shared"]` — a path that leaves the lint root, so the canon
files can only come from `shared/`'s own ESLint config.

`no-config/` is the same shape with no config at all in `shared/`: ESLint lists no
file there, so the run must fail with `componentsFolder names no file ESLint would
lint` instead of reporting a clean workspace.

`broken/` is the same shape with a `shared/eslint.config.cjs` ESLint cannot read:
the run must fail with `componentsFolder "<folder>": ESLint cannot read the
config that applies to it — <first line>`.

Each half is linted from inside its own `project/` folder (the canon path is
relative to it), so there is no `expected.json`: this sheet is driven by
`tests/output.test.ts`.
