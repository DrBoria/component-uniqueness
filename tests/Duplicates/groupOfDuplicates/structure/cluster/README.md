Стенд: приложения репозитория md-starter (md-search и _template-styleguide), не библиотека.
Папка называется `cluster`, а не по одному сигналу: в репозитории нет реальной тройки приложений
с ОДИНАКОВЫМ не-structure topSign (см. «Честный вывод» ниже), поэтому лист назван по тому, что делает
движок — складывает три приложения на один канон в missing-кластер.

Канон: ReplaceInput (`apps/md-search/src/frontend/views/components/ReplaceInput.tsx:1-37`) → canon/a.tsx, байт-в-байт, файл не редактировался.
Группа, байт-в-байт:
- PaletteGenerator (`apps/_template-styleguide/components/theme-editor/PaletteGenerator.tsx:1-13`) → b.tsx;
- SearchActions (`apps/md-search/src/frontend/views/components/SearchActions.tsx:1-49`) → c.tsx;
- FindInFoundButton (`apps/md-search/src/frontend/views/components/FindInFoundButton.tsx:1-78`) → d.tsx.

Прогон по стенду: все три — error против ReplaceInput (0.509 / 0.509 / 0.475), движок сворачивает их в кластер SharedReplaceInput (каталог, missingClusters), в findings не остаётся ничего.
topSign по парам: SearchActions — structure (structure 0.75, behavior 0.50, framework 0.57), FindInFoundButton — structure (те же 0.75 / 0.50 / 0.57), PaletteGenerator — behavior (behavior 1.00, structure 0.57, framework 0.23).

Честный вывод: в репозитории нет реальной тройки приложений с ОДИНАКОВЫМ не-structure topSign. Стили прикладного кода — tailwind/className, styles-сигнал у приложений равен 0; behavior-лидирующих пар к одному канону только одна (ReplaceInput ↔ PaletteGenerator). Поэтому лист назван behavior по ведущей паре группы, но у двух участников topSign structure — это записано как есть, а не подогнано под имя папки.

Expectation: ONE finding at `canon/a.tsx:6` — one `groupOfDuplicates` message whose text
lists `PaletteGenerator` (`b.tsx:5`), `SearchActions` (`c.tsx:5`) and
`FindInFoundButton` (`d.tsx:10`). The three pairs inside the group are not findings of
their own.
