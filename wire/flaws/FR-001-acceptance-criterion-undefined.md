---
id: FR-001
title: Acceptance criterion "expected_jbo" implies string equality, but Lojban surface variation is huge
severity: BLOCKER
stage: contract
---

# Description

The battery schema ships `expected_jbo` as a single string, and the definition-of-done
says the generator output is "parse-verified". Nothing specifies HOW the golden harness
compares generator output to `expected_jbo`. If `test/run-golden.js` does exact string
equality, honest generators will false-fail on legal variation:

- optional `cu` before the selbri (`mi pu dunda lo cukta la meris.` vs `mi cu pu dunda lo cukta la meris.`)
- name-pause placement and cmevla form (`la meris.` vs `la .meris.` vs rafsi-based `la merisix` — all legal for "Mary")
- modal placement (selbri-tail vs before selbri with `be`-reordering)
- `zo'e` explicit vs elliptical omission (contract says `null` = elliptically omitted; a generator emitting `zo'e` is ALSO legal camxes Lojban and semantically identical)
- equivalent sumti order when FA-marked

50 of 60 battery items carry an `expected_jbo` string. Under exact-match, the pass rate
measures canonicalization luck, not correctness.

# Minimal repro

`mi cu pu dunda lo cukta la meris.` ≠ `mi pu dunda lo cukta la meris.` as strings;
both parse `snada` and denote the same bridi. A correct generator emitting the first
form fails every dative test.

# Suggested direction

Do NOT invent a fuzzer. Pick ONE of:
1. **Canonical emission profile** (recommended): the contract publishes the exact
   emission profile (no `cu` when subject is a bare cmavo; `zo'e` never emitted for
   null places; modals in frame order after selbri; names as `la <word>.`), and the
   harness compares strings exactly. Generator determinism makes this cheap; testers
   already wrote expected strings in this profile.
2. **Structural comparison**: normalize both strings via `ilmentufa_exp` tree
   (strip `cu`, whitespace, drata nodes) and compare trees.

Add one line to MODULE-CONTRACT.md making the choice explicit, before C1 writes
`src/generate.js` emission order by guesswork. If neither is chosen, expect a
BLOCKER-level failure cascade at first battery run.
