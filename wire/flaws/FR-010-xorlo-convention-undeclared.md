---
id: FR-010
title: xorlo plural/article conventions are contestable — battery needs a declared convention
severity: NOTE
stage: spec
---

# Description

Under xorlo, `{lo verba}` does not mean "the child" and does not encode singular or
plural the way English does. Yet the battery (and any honest English→Lojban v0) must
map English articles/plurals to SOMETHING. The contestable spots, all exercised in
the battery:

- "The children played" → `{lo verba pu kelci}` (G013). The `loi verba` (mass) and
  `ro lo verba` camps will both object.
- "A man is at the door" → `{su'o lo nanmu ...}` (G026). Others write bare `{lo}`.
- "The moon" → `{le lunra}` (G027) vs `{lo lunra}` vs `{la lunra}`.

None of these is a parse failure or a divergence-rule violation — they are
register-convention choices. Without a declared convention, 27 `uncertain:true`
battery items give the coders no ground truth, and the trust-slider will "learn"
whichever random choice the HumanQueryBackend happened to make.

# Minimal repro

Three fluent Lojbanists will give three strings for G013. All parse. All are xorlo-
compatible depending on the reading of "the children".

# Suggested direction

Add a short "Register conventions" section to SPEC-v0.1 (testers propose, Echo
ratifies): bare `lo` for English definites and indefinites alike; `su'o lo` only when
the existential is load-bearing (battery G026/G038 pattern); `le` never by default;
plural morphology in English never forces plural marking in Lojban; collective/distributive
questions are genuine queries (G028). Mark the whole section "v0 register, revisable" —
the commitment log then records deviations as meaningful data instead of noise.
