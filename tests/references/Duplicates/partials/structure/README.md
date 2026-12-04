Стенд: packages/components + apps/md-search, репозиторий md-starter.
Канон: ProgressBar (/home/legion/Documents/fun/md-starter/packages/components/atoms/ProgressBar/index.tsx:1-52, один файл, без styles.ts) → canon/a.tsx, байт-в-байт.
Кандидат: IndeterminateProgressBar (/home/legion/Documents/fun/md-starter/apps/md-search/src/frontend/views/components/IndeterminateProgressBar.tsx:1-35) → b.tsx, байт-в-байт.
Что повторяется: только фрагмент канона — внешний трек и внутренняя заливка (два вложенных div с высотой/радиусом и анимацией ширины); значения прогресса, $status и styled-components канона у приложения нет.

Прогон по стенду: 0 матчей, 0 dropped — фрагмент не дотягивает даже до warn, пара в каталог не попадает.
Ожидание листа: partDuplicate на b.tsx:15. Получено: пусто — код partDuplicate движок не эмитит (в каталоге нет ни groups, ни parts; worker.ts отдаёт parts: []). Лист объявлен через gaps в references.test.ts и остаётся зелёным.

Честно: это не «движок увидел фрагмент и промолчал», а «движок не нашёл пару вовсе». Лист фиксирует целевое поведение: частичное совпадение должно репортиться отдельным кодом, а не теряться.
