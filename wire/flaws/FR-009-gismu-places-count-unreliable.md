---
id: FR-009
title: data/gismu.json "places" count is a fragile arity signal
severity: MINOR
stage: data
---

# Description

The contract's example record: `{"word":"klama","args":[...],"places":5,"rafsi":[...]}`.
A bare integer arity derived from the jbovlaste definition string is unreliable:

- Definitions conflate frames: **canja** (exchange) is one definition string covering
  two distinct argument structures (x1 exchanges x2 for x3 with x4 / x1,x4 are traders).
- Several gismu have optional or rarely-filled trailing places (vecnu x4 price,
  bevri x4/x5) — a fixed arity invites the generator to emit `zo'e` padding or reject
  frames that omit them, depending on how literally coders read "one slot per place".
- The "args" array in the example is itself underspecified (human-readable strings?
  machine-parsed x1..xn labels?) and no extraction spec says which definition to take
  when jbovlaste has several entries per gismu (the dump has multiple <valsi> blocks
  for some words — extraction must filter, e.g. prefer officialdata, first definition).

# Minimal repro

`canja` places count from the bundled dump: the definition maps to either 3 or 4
sumti depending on which clause you count. An arity check against a fixed integer
will produce different results for C1 and C2, silently.

# Suggested direction

In `tools/extract-gismu.js` spec (C1's job): store the RAW jbovlaste definition string
verbatim as `def`, plus `places` computed as max(xN) over the string, plus a
machine-readable `placeLabels: ["x1 donor", ...]` parsed from `$x_N$` tokens. Record
the jbovlaste dump hash/date in the JSON header. The frame builder should treat
arity as MAX and allow any tail to be null — state that explicitly in the contract
so no one emits zo'e-padding (see FR-001 on zo'e vs ellipsis).
