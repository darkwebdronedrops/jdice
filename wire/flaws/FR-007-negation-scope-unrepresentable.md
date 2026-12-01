---
id: FR-007
title: Negation is a boolean — bridi-na vs na ku vs no-lo and na/quantifier interaction unrepresentable
severity: MAJOR
stage: contract
---

# Description

The Frame has `negation: false`. That is the weakest possible model. The battery's
negation cases need at least these distinctions:

- **Bridi negation placement**: `{ro lo nanla cu na pu klama}` (each boy: not came)
  vs external `{na ku ro lo nanla cu pu klama}` (not all came). G044's two readings
  differ ONLY by na placement — a boolean cannot carry it, and the two strings
  diverge (exactly what the divergence rule exists to query).
- **na + quantified object**: `{mi na pu viska su'o lo gerku}` ("didn't see any dog"
  = saw zero) vs `{mi na pu viska lo gerku}` (predicate denial, lo reading weaker).
  G043.
- **Negative quantifiers**: `{no lo prenu cu pu klama}` (G042) — negation lives in
  the quantifier cmavo, not in `negation: true`.

With a single boolean, all three collapse to one flag, and the generator has no
basis for choosing where to emit `na`.

# Minimal repro

G044 English: "All the boys didn't come." Two committed strings:
`ro lo nanla cu na pu klama` (∀¬) / `na ku ro lo nanla cu pu klama` (¬∀).
Both parse `snada`. One bit cannot select between them.

# Suggested direction

Replace `negation: boolean` with `negation: {position: 'bridi'|'external'|null, quantifier?: Frame-quantifier}`.
'external' renders `na ku` sentence-initially; 'bridi' renders pre-selbri na;
quantifier-negation (`no lo`) is carried by the quantifier field (see FR-006), with
`negation: null`. Document the semantics mapping briefly: bridi-na with `su'o` in the
scope = "didn't any", `no lo` sumti = "nobody", external na ku = sentential not.
Keep it minimal — the battery only exercises these three patterns.
