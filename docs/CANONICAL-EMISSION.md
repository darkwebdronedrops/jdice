# Canonical Emission Profile v0.2 — the ONE Lojban surface (integrator-pinned)

Source of truth: `golden/battery.json` expected strings (all parse-verified by Tester 1). The generator MUST emit exactly this surface; the harness compares with exact string equality. Every rule below is cited to a battery case.

## Word order
`subject → [na] → [tense] → selbri → x2 → x3 → … → modals-with-args → .`

NOT the old contract order. No clause-initial sumti stacks. [G001, G002, G043]

## The nine rules

1. **Tense**: bare `pu` / `ba` between subject and selbri. Never `pu ku`. Present unmarked. [G002 `mi pu dunda`, G007 `mi pu klama`]
2. **Negation**: `na` immediately before the tense/selbri block, AFTER the subject: `mi na pu viska`. One representable scope in v0.2 (pre-selbri). Scalar `na'e`, `naku` fronting, and verb-internal scope are **declared out-of-scope** (FR-001/FR-002 disposition). [G043, G044]
3. **`cu`**: emitted IFF the subject ends in a description or quantifier (`lo`, `le`, `ro lo`, `su'o lo`) — never after pronouns (`mi`, `do`, `mi'a`, names). [G001 `lo nanmu cu viska` vs G002 `mi pu dunda`; G038 `su'o lo ckiku cu cpana`; G027 `le lunra cu melbi`]
4. **Descriptions**: `lo <gismu>` / `le <gismu>`, bare, no `ku` unless grammar forces. [G001]
5. **Articles**: `the`/`a` plain noun → `lo` (xorlo default). Existential `some/any` in negated or existential contexts → `su'o lo`. Universals → `ro lo`. [G043 `su'o lo gerku`, G044 `ro lo nanla`, G038]
6. **Names**: `la <name>.` — ALWAYS period-terminated. [G002 `la meris.`, G033 `la djan.`]
7. **Interior gaps**: `zo'e` for skipped mid-sequence places; following places use FA tags (`fi`, `fo`) to stay aligned. Trailing nulls dropped. [G033 `ctuca lo verba zo'e fo la lojban.`]
8. **Modals**: pre-selbri `ka'e` (capacity) — post-selbri modals with arguments use `<bai> <sumti>` e.g. `pi'o lo dakfu` (FR-024 fix). [G029, G039]
9. **Sentence**: final period always. [all cases]

## Place-args value model (contract extension — supersedes MODULE-CONTRACT §Frame)
Each `placeArgs[i]` may be:
- `null` — gap (rules 7)
- string pronoun: `'mi' | 'do' | 'mi'a' | ...`
- `{type:'description', word:'gerku', article:'lo'|'le'|'ro lo'|'su\'o lo'}` — default article `lo`
- `{type:'name', word:'meris'}` — renders `la meris.`
- `{type:'zoi', text:'market'}` — `zoi gy. market gy.` (uncommitted content; generator never invents fu'ivla)
- `{type:'nu', clause:<Frame>}` — abstraction clause (v0.2 machinery, uncertain battery set)
- `{type:'connective', op:'joi', left, right}` — v0.2 machinery

## SE-conversion (FR-005 fix)
`selbri` may carry `{se:'se'|'te'|'ve'|'xe'}`; generator prepends and place-order flips accordingly (`te vecnu` = buy). Validator accepts.

## Resolved-by-decision (no further debate)
- FR-012 junk-parse: C1's tree-walk in verify.js is the gate. Resolved.
- FR-004 possessive `with`: query option renders `lo nanmu ponse be le lenjo` (tanru approximation, semantically loose but parse-clean) with a code NOTE: poi-clauses replace this in v0.3. Better an honest tanru than an unaskable question.
- Modal target indexing: **1-based** (x1 = 1).
- Lujvo morphology filter (bare `pamlim` parses as cmevla): v0.2 accepts lowest-score jvozba candidate as-is; NOTE in code.
