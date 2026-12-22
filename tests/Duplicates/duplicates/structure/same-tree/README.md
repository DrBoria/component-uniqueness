# same-tree

Two component declarations render the SAME element tree with the same literal
texts; only the declaration names differ. Structure agrees on every paired
element (tag, text, count), so the pair is a `duplicate`.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.55` (дефолт политики CU, §5 «Пример 1»). Изолированный `structure` даёт паре
`0.656250` ≥ 0.55. Дефолтная политика продукта не меняется.
