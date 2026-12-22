synthetic (шаг 3 порядка выбора примера): написан вручную, максимально похоже на код библиотеки; реального примера не нашлось ни в workspace, ни в интернете.

Шаг 1 — обыск всего workspace (не только Jabberwock/md-search/atoms): полный обход apps/** и packages/** (1947 файлов .ts/.tsx, ripgrep + хеш содержимого + кластеризация по 5-строчным шинглам, 472 файла .tsx).
- Полных дубликатов исходников — 80 наборов; наборов из четырёх разных файлов ровно один: packages/vscode-extension-devtool-mcp/src/stores/{apollo,mobx,redux,zustand}/history.ts (использован в eu-листе Duplicates/groupOfDuplicates/history).
- Кластеры похожих .tsx (≥3 файла): три копии отчётных страниц пакетов *-uniqueness (report/user-report/src/{ReportPage,screens,vocabulary}.tsx — сгенерированное подобие, не компоненты предметной области) и пять CustomFields-вью apps/_template-keystone/admin/components/CustomFields/{Text,Integer,LongText,Relationship,RelationshipMany}/views.tsx.
- Вью CustomFields проверены прогоном cu как группа: канон Text + Integer/LongText/Relationship/RelationshipMany → `canonCount: 1, appCount: 4, matches: 0` — движок не считает их компонентами вовсе (это конфигурации вью, а не React-компоненты). Группы частичных пар не возникает.
- Отдельно проверены: apps/Jabberwock/src (878 файлов, каталог не построился за 512 с), apps/md-search/src, packages/components/{atoms,molecules,sections}, apps/_template-styleguide/components, прежние листы cu.
Итог шага 1: реальной группы из четырёх компонентов, чьи пары складывались бы из частичных совпадений, в workspace нет; у cu частичные пары не эмитятся вовсе (в каталоге нет ни `groups`, ни `parts`, worker отдаёт `parts: []`).

Шаг 2 — поиск примера в интернете (2 запроса: «three components partially duplicating design system Card copied into apps», «shadcn ui copied components multiple apps partial duplication»): нашлись только рассказы о самом явлении — openstatus.dev/blog/shadcn-component-registry, akash-m.com/blogs/2026-10-forty-eight-identical-components, thexap.com/blog/shared-ui-package — без пригодного кода «три частичные копии одного канона»; адаптировать нечего.

Шаг 3 — этот лист, написан вручную.

Стенд: packages/components (atoms + molecules); стиль файлов повторяет atoms/ProgressBar и atoms/Sparkline библиотеки — styled-components, transient-пропсы `$`, `@md-code/styles`.

Канон: Sparkline (canon/a.tsx) — трек с хайрлайном и построение пути по точкам.
Кандидаты, каждый повторяет свою часть канона:
- b.tsx MetricSparkline — трек и spreading точек в путь, плюс подпись метрики;
- c.tsx SparklineStrip — трек и разметку нескольких рядов в одной полосе;
- d.tsx TrendSparkline — построение пути и точку хвоста серии.
Попарно ни одна пара не дубликат целиком: у каждой свой набор пропсов, свой набор слоёв, своё поведение.

Ожидание листа (из смысла примера, не из вывода движка): `duplicatedPart` на b.tsx:45, c.tsx:41, d.tsx:37 и группа из четырёх файлов (canon/a.tsx + b + c + d). Получено: пусто — движок не находит пары вовсе, поэтому лист объявлен через gaps в references.test.ts и остаётся зелёным; когда частичные пары появятся, он упадёт на отсутствии группы.

## Правки против 100 % совпадения

- `c.tsx` — у `StripPlot` два CSS-объявления переставлены, локаль `step` в `stripPath` названа `stride`, а тернарник разбивки записан наоборот (`points.length <= 1 ? width : width / (points.length - 1)`).
- `d.tsx` — у `TrendPlot` другой текст в том же блоке (комментарий рядом с `display: block`), локаль `step` в `trendPath` названа `stride`, тернарник тоже переставлен (`values.length <= 1 ? …`).
- `canon/a.tsx` и `b.tsx` не тронуты.

## Ожидание по документу

Прежнее ожидание (три `duplicatedPart` + группа из четырёх) противоречит §6
items 10–11: все четыре записи — куски верхнего уровня (родителя нет), поэтому
`duplicatedPart` неоткуда взяться; совпавшие пары дают один класс
`{4, 8, 11, 15}` → одна находка `groupOfDuplicates` на первой записи класса
`b.tsx:45` (наименьший `record_id` = 4) с участниками `c.tsx:41`,
`canon/a.tsx:49`, `d.tsx:37`.

## Политика листа

`eslint.config.cjs` листа перекрывает дефолт продукта (skill testing; §5.0 —
веса категорий не ренормализуются): изолирован признак `structure` —
`weights: { structure: 1, styles: 0, framework: 0, a11y: 0, behavior: 0 }`, порог
`0.16` (свой порог листа: §5.0 — `score_cat = raw × conf`, одна пара при `m = 2`
даёт `volume = 1/3`; изолированный `structure` даёт трём парам класса `0.492188`
и `0.204082`, слабейшие пары класса — `0.164063`, следующая пара — `0`).
Дефолтная политика продукта не меняется.
