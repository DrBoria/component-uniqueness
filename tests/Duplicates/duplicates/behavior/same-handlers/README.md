# same-handlers

Both components wire the same three handlers (`onSubmit` on the form,
`onChange` on the input, `onClick` on the button) and render the same elements.
The button's label differs, so structure's text rule disagrees — behaviour
agrees on every authored handler and on the interactive tags.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing: «Дефолты
лежат в `config/defaults.ts` пакета; то, что задано в `eslint.config`, их
перекрывает»; §5.0 — веса категорий не ренормализуются): изолирован признак
`behavior` — `weights: { behavior: 1, structure: 0, styles: 0, framework: 0,
a11y: 0 }`, порог `0.55` (дефолт политики CU, §5 «Пример 1»). Изолированный
`behavior` даёт паре `0.628571` ≥ 0.55. Дефолтная политика продукта не меняется.
