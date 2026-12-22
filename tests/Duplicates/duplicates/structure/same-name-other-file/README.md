# same-name-other-file

A component named exactly like the canonical one, declared in another file whose
basename spells that name too (`tag.tsx`). The tree, the handlers and the child
component are the same; the name category agrees on spelling and on the file
basename. Nothing short-circuits: the score is still the engine's.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.55` (дефолт политики CU, §5 «Пример 1»). Изолированный `structure` даёт паре
`0.656250` ≥ 0.55. Дефолтная политика продукта не меняется.
