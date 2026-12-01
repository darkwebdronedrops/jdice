---
id: FR-005
title: SE-conversion (te vecnu) not representable — selbri type enum has no place-swap
severity: MAJOR
stage: contract
---

# Description

The Frame selbri is `{type:'gismu'|'lujvo'|'fuivla', word:'klama'}` — a type tag plus
a word. There is no field for SE-conversion. But the v0 verb list's buy concept
REQUIRES it: **vecnu** is x1=seller, x2=goods, x3=buyer, x4=price. English "I bought
the car from Mary" has the buyer as subject. The de-facto standard rendering is
`{mi pu te vecnu lo karce la meris.}` — `te` swaps x1↔x3, so placeArgs slots must be
filled in the SWAPPED order (buyer→x1, goods→x2, seller→x3), not the jbovlaste order.

If the frame builder naively fills vecnu places in jbovlaste order, the generator
emits `{mi pu vecnu lo karce la meris.}` = "I sold the car to Mary" — a clean parse,
a catastrophic meaning inversion, and the verifier will NOT catch it (parse gate
passes; means-check is stretch).

Battery G020 is the trap. The same issue lurks for any future SE concepts (se klama =
is gone-to, etc.) and for lujvo built from swapped rafsi.

# Minimal repro

- `{mi pu te vecnu lo karce la meris.}` parses, means "I bought the car from Mary."
- `{mi pu vecnu lo karce la meris.}` parses, means "I sold the car to Mary."
Differ by two letters; the parse gate cannot distinguish them.

# Suggested direction

Extend selbri: `{type, word, se?: 2|3|4|5}` where `se` records the SE conversion and
`placeArgs` are ALWAYS filled in emission order (post-swap). Generator emits the SE
cmavo prefix. Document in MODULE-CONTRACT that the interpreter must fill places in
emission order, and that `data/gismu.json` stores jbovlaste order (document the
inversion rule once, centrally). Add a verifier stretch note: exact-string + place
check against frame, since the parse gate alone is blind to this class of error.
