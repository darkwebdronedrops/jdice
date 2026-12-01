# SPEC v0.2 — Amendments (integrator rulings on swarm findings)

Supersedes conflicting lines in SPEC-v0.1.md and MODULE-CONTRACT.md. Authority: Echo, integrator.

## BLOCKER dispositions

1. **FR-001/FR-002 (negation scope)** — CUT, not built. v0.2 represents exactly one negation: pre-selbri `na` (subject → na → tense → selbri). `na ku` fronting, scalar `na'e`, and "can not" vs "cannot" scope both parse but are declared OUT OF SCOPE; the interpreter commits the pre-selbri reading and the commitment log records the reading taken. Rationale: honest cut beats half-built wall.
2. **FR-003 (quantifier ordering)** — SUBSET. Subject quantifiers only (`ro lo`, `su'o lo`); object bare nouns → `lo` default, no query (string-invisible in generator). "Every man loves a woman" ordering ambiguity: committed to surface order, logged. Stretch: see §Stretch.
3. **FR-004 (possessive with-PP)** — CANONICAL-EMISSION §Resolved: tanru approximation `lo nanmu ponse be le lenjo` with NOTE; poi-clauses v0.3.
4. **FR-022 (interpreter→frame boundary break)** — CONTRACT EXTENDED: rich placeArgs value model (CANONICAL-EMISSION §Place-args). Validator must accept all listed value types; strict rejection was the break.

## MAJOR dispositions
- **FR-023** — Resolved by CANONICAL-EMISSION.md (nine rules). Harness compares exact strings against this surface.
- **FR-024 (modal sumti)** — modals entries `{cmavo, target?, arg?}`; `arg` renders post-selbri as `<cmavo> <sumti>`.
- **FR-005 (SE-conversion)** — `selbri.se` field; generator prepends + flips place order. Unblocks G020 (`te vecnu`).
- **FR-006 (abstraction places)** — v0.2 stretch (see below); djica/pilno/bilga nu-clauses supported for the uncertain battery set.
- **FR-007 (have→ponse)** — `have` renders `ponse` with possessor/possessed mapping per verb-list note; object-first frames flagged in log.
- **FR-008 (patch composition)** — framePatch deep-merge; `{type:'X'}` objects REPLACE at their key path (documented in interpreters/human.js header).
- **FR-009 (scalar negation)** — CUT with FR-001.
- **FR-010 (BAI-less gismu as modals)** — kansa/ponse-class: use nu-clause or be-phrase approximations; BAI inventory not extended in v0.2.
- **FR-011 (verify retry loop)** — generator gets ONE retry from interpreter with parse error context; second failure = hard fail, exit 1. No unbounded loops.
- **FR-012 (camxes junk)** — RESOLVED (C1 tree-walk gate).

## Testers' overlapping reports
T1 FR-001..FR-010 and T2 FR-001..FR-022 overlap on negation/quantifier territory with different severities. Integrator ruling: T2's IDs win for BLOCKERs (dynamically confirmed); T1's data notes stay attached to battery cases. Dedupe not required for v0.2 ship; v0.3 cleanup.

## v0.2 pass bar (ship gate)
- All `uncertain:false` battery cases: G001–G023 (query + committed) and G051–G060 (out-of-scope): 100% of committed/query frames correct, exact-string compare on committed cases.
- Stretch (not ship-blocking): uncertain set machinery — nu-clauses (djica/pilno/bilga), `ka'e`, `ro lo`, `su'o lo`, connective `joi`, `te vecnu` SE. Land what lands cleanly; log the rest as out-of-scope-honest.

## LLM room status
Unchanged: LLMBackend exists, env-configured, unused in v0.2. Corpus assets at ship: golden battery (60) + adversarial battery (56) + commitment logs + 1342-gismu table.
