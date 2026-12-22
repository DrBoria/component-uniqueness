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

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` — это
единственная категория, которая у пары совпадает, —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.55` (дефолт политики CU, §5 «Пример 1»). Изолированный `structure` даёт паре
`0.656250` ≥ 0.55. Игноры листа (`**/node_modules/**`, `**/dist/**` из
`app/eslint.config.cjs` и `ext/components/eslint.config.cjs`) раннер сливает и в
плоский конфиг, и в `settings.scan.ignoreDirs`. Дефолтная политика продукта не
меняется.
