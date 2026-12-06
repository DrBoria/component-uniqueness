Стенд: packages/components (atoms + molecules), репозиторий md-starter.
Канон: Loading (`packages/components/atoms/Loading/index.tsx:68`) → canon/a.tsx, байт-в-байт вместе со styles.ts.
Группа, байт-в-байт: Badge (`packages/components/molecules/Badge/index.tsx:40`), Button (`packages/components/molecules/Button/index.tsx:39`), StatusLabel (`packages/components/molecules/StatusLabel/index.tsx:39`).
Прогон по стенду: все три — error против Loading (0.499 / 0.477 / 0.430, topSign structure).

Expectation: ONE finding at `canon/a.tsx:68` — one `groupOfDuplicates` message whose text
lists `Badge` (`b.tsx:40`), `Button` (`c.tsx:39`) and `StatusLabel` (`d.tsx:39`). The
three pairs inside the group are not findings of their own.
