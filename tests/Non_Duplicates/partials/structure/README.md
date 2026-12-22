Стенд: packages/components (atoms + molecules), репозиторий md-starter.
Канон: Chip (/home/legion/Documents/fun/md-starter/packages/components/atoms/Chip/index.tsx:1-56 и styles.ts:1-39; строка `import ... from "./styles";` удалена, styles.ts дописан в конец) → canon/a.tsx.
Кандидат: Badge (/home/legion/Documents/fun/md-starter/packages/components/molecules/Badge/index.tsx:1-51) → b.tsx, байт-в-байт. tsconfig.json в листе нет: алиас для `@md-code/components/loading` здесь не нужен, Badge разбирается как есть.

Что общего: обе — маленькие «пилюли»-метки с вариантами ($status/$active/$nowrap у Chip, $status и тон у Badge), то есть один-два признака (роль и форма), и ничего больше.
Прогон по стенду: 0 находок, 0 dropped. Пары нет даже на уровне warn — ни структура, ни стили не совпадают настолько, чтобы говорить о частичном дубле.

Ожидание листа: findings: [] — частичного дубля быть не должно. Получено: пусто. Статус: ok.
