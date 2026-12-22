# styles · promo-styled-vs-tailwind

Both components are from `duplicates.md` (the `<!-- Styles -->` block), copied byte for byte.

| sheet file | source | entity |
| --- | --- | --- |
| `canon/a.tsx` | `duplicates.md:3-42` | `PromoBox` — five `styled.*` blocks, 12 declarations |
| `b.tsx` | `duplicates.md:44-65` | `PromoPanel` — native tags and 12 Tailwind utility classes |

What the sheet proves: the same layout and the same twelve values (`14px` / `18px`
spacing, `#fafafa` / `#f0f0f0` background, `19px` / `17px` heading, `pointer` cursor,
`opacity-95` / `0.85` …) written in two style dialects. The Tailwind classes are real,
as in the source; the sheet requires the class reader to expand them into declarations.

Expected: `b.tsx:1:duplicate` (severity `error`), confidence **0.64** — the number the
CLI prints (two decimal places). One match — one record: `canon/a.tsx` is the reference,
it is not flagged on its own line.

The neighbouring sheet `styles/same-classes` holds the same components but with the
Tailwind classes replaced by inline styles (see its README); this sheet keeps the classes
as written.
