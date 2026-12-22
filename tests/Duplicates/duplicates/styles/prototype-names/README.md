# styles · prototype-names (synthetic)

Synthetic sheet. What it proves: a styled block named `constructor` and a
component named `toString` are ordinary pieces — names that exist on
`Object.prototype` must not be swallowed by a plain-object counter, must reach
stream-2 keys, and the pair must be judged without throwing.

- `a.tsx` — styled block `constructor`, helper `Label`, component `toString`
  rendering `Weekly deal`.
- `b.tsx` — the same declarations rendering `Monthly offer` (the only text
  differs).

Both components have the same structure and the same CSS declarations, so the
rule reports one `duplicate` on the pair's first record (`a.tsx`, its
declaration line 14).

## Sheet policy

`eslint.config.cjs` overrides the product default (testing skill; §5.0 — the
category weights are not renormalised): only `styles` is weighed —
`weights: { structure: 0, styles: 1, framework: 0, a11y: 0, behavior: 0 }`,
threshold `0.55` (the CU default, §5 Example 1). The product's default policy is
unchanged.

Document line: §1.2 (the index keys are built from the parser's vocabulary —
every name counts, whatever it spells), §2.6 (stream-2 keys are read by every
product).
