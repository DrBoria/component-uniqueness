# Index/four-products

One sheet, four products in ONE ESLint run: the sheet's own `eslint.config.cjs`
is the consumer shape — `createSagaRule` for CU, UU, EU and FA together — and
its fixtures are the three `duplicates.md` pairs:

| sheet file | pair | product finding |
| --- | --- | --- |
| `PromoBox.tsx`, `PromoPanel.tsx` | `<!-- Styles -->` (styled blocks vs Tailwind classes) | CU `duplicate` on `PromoBox.tsx:29` (the pair's first record) |
| `calcScoreA.ts`, `calcScoreB.ts` | `<!-- Utils -->` (`if/else` vs `switch (true)`) | UU `duplicate` on `calcScoreA.ts:1` |
| `FileContextA.ts`, `FileContextB.ts` | `<!-- Entity -->` (`type` literal vs `interface`) | EU `duplicate` on `FileContextA.ts:1` |
| `PromoPanel.tsx` | the Tailwind side of `<!-- Styles -->` | FA `no-tailwind` violation on `PromoPanel.tsx:1` (the sheet's own rule in `architecture.yaml`) |

What this sheet proves:

- all four products run in one config on one root and report their own findings
  (the expected findings name the rule id of every finding);
- the shared L1 (normalization) is ONE hash per run for all four products
  (`run_meta.l1_norm_hash`) — the four rules do not each normalize the tree;
- the second pass over the same folder (`rerun: true`) reports the identical
  findings for all four products: `CACHE_HIT` for each namespace.

Document line: §3.1 (one normalization hash per run, shared by all four products),
§1.4 steps 3 and 5, §3.2.
