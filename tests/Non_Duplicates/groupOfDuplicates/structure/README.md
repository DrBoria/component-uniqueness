Стенд: packages/components (atoms + molecules), репозиторий md-starter.
Каноны:
- Loading (/home/legion/Documents/fun/md-starter/packages/components/atoms/Loading/index.tsx:1-73 и styles.ts:1-144; строка `import ... from "./styles";` удалена, styles.ts дописан в конец — как в соседнем листе Duplicates/groupOfDuplicates/structure) → canon/loading.tsx;
- CentralModal (/home/legion/Documents/fun/md-starter/packages/components/atoms/CentralModal/index.tsx:1-30, один файл) → canon/central-modal.tsx.

Две независимые пары, байт-в-байт:
- b.tsx = Badge (/home/legion/Documents/fun/md-starter/packages/components/molecules/Badge/index.tsx:1-51);
- c.tsx = FullScreenModal (/home/legion/Documents/fun/md-starter/packages/components/atoms/FullScreenModal/index.tsx:1-41).
tsconfig.json нужен только ради алиаса `@md-code/components/loading` → canon/loading.tsx (Badge импортирует Loader по этому имени).

Прогон по стенду:
- b → Loading: duplicate, error 0.499, topSign structure (structure 0.98, styles 0.36, framework 0.53);
- c → CentralModal: duplicate, error 0.510, topSign framework (structure 0.67, behavior 0.50, framework 0.77).
Дополнительно dropped: Badge → Loader («composition, not a duplicate»), на findings не влияет.

Ожидание листа: ровно два duplicate (с реальными topSign) и ни одного groupOfDuplicates. Движок группирует только ≥3 разных приложения на один канон (/home/legion/Documents/fun/md-starter/packages/component-uniqueness/filter/missing-component.ts, MIN_CLUSTER = 3), поэтому две пары остаются двумя находками; `"groups": []` фиксирует, что группы быть не должно.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.27` (свой порог листа: §5.0 — `score_cat = raw × conf`, одна пара при `m = 2`
даёт `volume = 1/3`; изолированный `structure` даёт `Badge ↔ Loading` `0.277778`
и `FullScreenModal ↔ CentralModal` `0.480000`, следующая пара — `0.034701`).
Дефолтная политика продукта не меняется.
