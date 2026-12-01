---
id: FR-008
title: Tense model (past/present/future) too thin for spec's own modal promises; modals untyped
severity: MINOR
stage: contract
---

# Description

The spec's scope says "basic modal (can, must, want)". The contract models
`tense: {time:'past'|'present'|'future'}` only. The battery's modal cases:

- G029 "He can swim." — capability `ka'e` (or `pu'i`, or `ca'a`)
- G039 "You may go." — permission (curmi-frame) vs possibility (ka'e)
- G030 "You must go." — obligation (bilga-frame) vs attitudinal `ei`
- G049 "She never eats meat." — frequency `no roi`
- G036/G009 etc. — event beginning `co'a` (die-as-event, verb-list #17)

None of these is a time value. They live in `modals: [{cmavo, target}]` — a
free-form list with no inventory, no typing (capability vs obligation vs frequency
vs aspect), and unclear `target` semantics ('selbri' vs place index).

Consequence: HumanQueryBackend proposals for the battery's modal/quantifier cases
cannot be represented uniformly; each coder will improvise a different encoding and
the commitment-log corpus (the training asset the spec cares most about) will learn
an inconsistent schema — the exact failure the spec's "schema stability is a feature"
line warns against.

# Minimal repro

`{lo ninmu cu no roi citka lo rectu}` (G049) — where does `no roi` live in the
Frame? Not time, not placeArgs, not a BAI modal on a place.

# Suggested direction

Keep it small but typed. Extend `modals` items to
`{kind:'instrument'|'purpose'|'capability'|'obligation'|'permission'|'frequency'|'location', cmavo, target?}`
with a documented v0 inventory: pi'o (instrument), mu'i (purpose), ka'e (capability),
bilga-frame (obligation), curmi-frame (permission), no roi (frequency),
ne'i/bu'u (location). Aspect (`co'a`, `ca'o`) and attitudinals (`ei`) may stay
unmodeled — but then the spec should say "can/must map to gismu frames, not modal
cmavo" so the battery's uncertain flags make sense to the coders.
