# Index/rerun

Source: the CU sheet `Duplicates/duplicates/structure/same-tree` — the two
component declarations (`canon/a.tsx` `MediaCard`, `b.tsx` `PictureCard`) and
the sheet policy that isolates `structure`, copied byte for byte.

What this sheet proves: the sheet is linted twice in the SAME working folder on
the second pass (the runner's `rerun` hook); the second pass reports exactly the
same findings as the first — the first pass wrote the index, the second reuses
it (`CACHE_HIT`).

Document line: §1.4 step 3 (`CACHE_HIT`), §3.2 (`planNamespaceInvalidation`).
