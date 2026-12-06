# outside-root

What this sheet proves: a canon folder OUTSIDE the folder ESLint was started
from is processed, never dropped, when the config states it.

`app/` is the lint root. Its `eslint.config.cjs` names the sibling canon folder
(`componentsFolder: ["../ext/components"]`), so `ext/components/b.tsx` is the
canonical component the copy in `app/a.tsx` must be held against.
`ext/node_modules/x.tsx` and `ext/dist/y.tsx` are copies of the same component
under the machine folders — they sit under the ignores and must not be reported.

Expected: ONE `duplicate` finding, on the copy in `app/a.tsx` at its declaration
line; nothing on `ext/components/b.tsx`, nothing under `ext/node_modules` or
`ext/dist`. Driven by `tests/references.test.ts` (the run starts in `app/`).
