Стенд: packages/components + apps/md-search, репозиторий md-starter.
Канон: ProgressBar (/home/legion/Documents/fun/md-starter/packages/components/atoms/ProgressBar/index.tsx:1-52, один файл, без styles.ts) → canon/a.tsx, байт-в-байт.
Кандидат: IndeterminateProgressBar (/home/legion/Documents/fun/md-starter/apps/md-search/src/frontend/views/components/IndeterminateProgressBar.tsx:1-35) → b.tsx, байт-в-байт.
Что повторяется: только фрагмент канона — внешний трек и внутренняя заливка (два вложенных div с высотой/радиусом и анимацией ширины); значения прогресса, $status и styled-components канона у приложения нет.

Прогон по стенду: 0 матчей, 0 dropped — фрагмент не дотягивает даже до warn, пара в каталог не попадает.
Ожидание листа: duplicatedPart на b.tsx:15. Получено: пусто — код duplicatedPart движок не эмитит (в каталоге нет ни groups, ни parts; worker.ts отдаёт parts: []). Лист объявлен через gaps в references.test.ts и остаётся зелёным.

## Ожидание по документу

Прежнее ожидание (`duplicatedPart` на `b.tsx:15`) противоречит §6 item 11:
`duplicatedPart` — только когда одна запись пары лежит внутри другой
(`records.parent_record_id`). Здесь обе записи — куски верхнего уровня
(`IndeterminateProgressBar` и `ProgressBar`, `parent=null`), значит совпавшая
пара — обычный `duplicate` на записи A (`b.tsx:15`).

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.39` (свой порог листа: §5.0 — `score_cat = raw × conf`, одна пара при `m = 2`
даёт `volume = 1/3`; изолированный `structure` даёт паре `0.395604`, следующая
пара — `0`). Дефолтная политика продукта не меняется.
