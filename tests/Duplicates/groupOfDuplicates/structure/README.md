Стенд: packages/components (atoms + molecules), репозиторий md-starter.
Канон: Loading (`packages/components/atoms/Loading/index.tsx:68`) → canon/a.tsx, байт-в-байт вместе со styles.ts.
Группа, байт-в-байт: Badge (`packages/components/molecules/Badge/index.tsx:40`), Button (`packages/components/molecules/Button/index.tsx:39`), StatusLabel (`packages/components/molecules/StatusLabel/index.tsx:39`).
Прогон по стенду: все три — error против Loading (0.499 / 0.477 / 0.430, topSign structure).

Expectation (по документу, см. ниже): ONE finding at `b.tsx:40` — one
`groupOfDuplicates` message whose text lists `Loading` (`canon/a.tsx:68`) and
`StatusLabel` (`d.tsx:39`). The pairs inside the group are not findings of their
own.

## Ожидание по документу

Прежнее ожидание (группа из четырёх на `canon/a.tsx:68`) противоречит документу:

- §6 item 10: класс — транзитивное замыкание совпавших пар, одна находка
  `groupOfDuplicates` на первой записи класса, `group_id` — наименьший
  `record_id` её класса. Класс здесь `{2, 6, 19}` → якорь `b.tsx:40` (Badge),
  участники `canon/a.tsx:68` (Loading) и `d.tsx:39` (StatusLabel).
- §5 «Пример 1» (строка «После отбора пары … через PostingCSR»): пары отбираются
  по общему ключу Потока 2. У `c.tsx:39` (Button) единственный ключ
  `cu:dom:tag:button`, его нет ни у одной другой записи, поэтому пар с Button нет
  вовсе — в классе его нет.
- §2.6 (строка «Кусок — каждое именованное объявление»): у записи — имя и строка
  объявления; участники называются по ним.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.27` (свой порог листа: §5.0 — `score_cat = raw × conf`, одна пара при `m = 2`
даёт `volume = 1/3`; изолированный `structure` даёт всем трём парам класса
`0.277778`, следующая пара — `0.034701`). Дефолтная политика продукта не меняется.
