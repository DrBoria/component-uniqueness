Стенд: packages/components (atoms + molecules), репозиторий md-starter.
Канон: packages/components/atoms/Loading/index.tsx:69 (Loading) → canon/a.tsx; файл компонента и его styles.ts скопированы байт-в-байт, styles.ts вставлен в тот же файл.
Кандидат: packages/components/molecules/Badge/index.tsx:40 (Badge) — байт-в-байт.
Прогон по стенду: error 0.499, structure 0.98, styles 0.36, framework 0.53 → duplicate, topSign structure.
Здесь: b.tsx:40 duplicate [structure].
tsconfig.json переводит единственный алиас @md-code/components/loading на канон (отдельного модуля-заглушки в листе нет).
