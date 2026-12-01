# Jdice v0.1 — The Lojban Commitment Engine (SPEC)

**Mission:** English→Lojban translator where every ambiguity the English smuggles in is surfaced to the user as a commitment query, and every commitment is logged as a permanent, re-runnable artifact. The translator as Socratic interlocutor — the string is the receipt.

**Owner:** Entaris. Build lane: Echo + sisters (swarm). Deliverable: public GitHub repo per AC's request.

## Scope v0 — the statement class
- Declarative SVO sentences only. No subordination, no relative clauses, no metaphor, no idioms.
- Verb concepts restricted to the top of the frequency curve (give, go, see, eat, speak, want, know, make, love, have, come, take, find, tell, work...). Testers own the canonical list (golden/verb-list.md).
- Present/past simple, basic modal (can, must, want), basic negation.
- Anything outside the class: the pipeline must say "OUT OF SCOPE: <reason>" rather than guess.

## Authorities (precedence order)
1. **Grammar gate:** camxes-compatible parse via the `lojban` npm package (ilmentufa/cmaxes backends). If it doesn't parse, it doesn't ship.
2. **Lexicon:** jbovlaste/sutysisku de facto definitions (bundled in the `lojban` package + sutysisku data).
3. **Register:** xorlo quantifier system (de facto standard). CLL conservatism noted but not default.
4. **Semantics check (stretch):** tersmu semantic parse for means-verification of committed frames.

## Pipeline (5 stages)
1. **Interpreter** — English input → candidate interpretations. PLUGGABLE BACKEND: v0 ships `HumanQueryBackend` (heuristic frame proposal + interactive commitment queries). `LLMBackend` interface defined now (see below) for when a model is wired in.
2. **Frame builder** — chosen interpretation → Lojban frame: selbri (gismu/lujvo/fu'ivla), place structure (sumti slots), quantifiers, tense/modal annotations.
3. **Generator** — deterministic frame → Lojban string. Lujvo via vlazba algorithm (bundled helpers in `lojban` package). No randomness, no model here. Ever.
4. **Verifier** — parse string (cmaxes/ilmentufa) → fail loops back to Interpreter with error context. Stretch: tersmu means-check.
5. **Commitment log** — append JSONL record per translation. Schema below. This log IS the corpus an LLM will later learn from. Design accordingly.

## Divergence & query protocol
- Only query where English readings produce **different Lojban strings**. If the target collapses the ambiguity ("gave Mary the book" / "gave the book to Mary"), do NOT ask.
- Queries are phrased **semantically in English**, with the formal commitment (cmavo/selbri) in parentheses as the reveal: "used the telescope to do it (pi'o), or the man owned it (ponse)?"
- Sort by downstream impact: selbri/place-structure choices (load-bearing) before modal garnish. Batch garnish into an end-of-run review.
- Defaults slider concept: `strict` (query everything divergent) vs `trust` (auto-commit learned preferences from the log).

## Commitment log schema (JSONL, one record per query/translation)
```json
{
  "id": "uuid",
  "ts": "ISO8601",
  "pipeline_version": "0.1.0",
  "source_text": "I saw the man with the telescope",
  "source_span": "with the telescope",
  "readings": ["instrumental", "possessive"],
  "commitment": {"type": "modal", "value": "pi'o"},
  "alternatives_rejected": ["ponse"],
  "output_string": "...",
  "input_hash": "sha256 of normalized input"
}
```

## LLM room (the "make room for an LLM" order)
- `src/interpreters/llm.js` defines `LLMBackend` interface: `proposeCandidates(inputText, lexiconHints) → Candidate[]`, `answerQuery(query) → Commitment`, configurable endpoint/key via env vars (JDICE_LLM_ENDPOINT, JDICE_LLM_KEY). NEVER hardcode keys. NEVER commit keys.
- v0 runs fully offline on HumanQueryBackend. The corpus (golden set + commitment logs, JSONL) is the training/eval asset a future model consumes. Schema stability is a feature: model learns the shape, not the strings.

## Team contract (swarm rules)
- **Team A (coders):** write code ONLY under `src/`, `test/`, and root config files. Read everything. Fix flaws by consuming `wire/flaws/FR-*.md`; after fixing, write `wire/fixes/FR-*.md` (what changed, commit ref if git-aware).
- **Team B (testers):** NEVER write or alter code. Write ONLY under `golden/` (test battery, expected outputs, expected commitment points) and `wire/flaws/FR-*.md` (flaw reports: input, expected, actual, severity, suspected stage). Severity scale: BLOCKER / MAJOR / MINOR / NOTE.
- **Echo (architect/integrator):** spec authority, final QA, sole git/GitHub operator.
- Coordination is FILE-BASED (DRIFT wire discipline). No cross-agent messaging required; report by writing files.

## Definition of done (v0)
- CLI: `node src/cli.js "I gave the book to Mary"` → commits to log, prints Lojban + parse-verified, or prints OUT OF SCOPE, or asks queries (interactive) / emits query list (batch mode `--batch`).
- Golden battery: 60 statement-class sentences with expected Lojban + expected commitment points; ≥80% pass rate with zero BLOCKERs open.
- README: what it is, how to run, LLMBackend wiring instructions, corpus format, license (MIT), credits to La-Lojban tooling stack.
- Public GitHub repo under darkwebdronedrops, link delivered to Entaris & AC.

## Key external resources (verified 2026-12-02)
- `lojban` npm package (La-Lojban/lojban): parser + lujvo + dictionary + glossing. Node ≥20.
- la sutysisku (la-lojban.github.io/sutysisku/en/): dictionary reference UI. MIT.
- camxes/ilmentufa: grammar gates.
- vlazba (La-Lojban/vlazba, Rust): lujvo scoring reference implementation.
- tersmu: semantic parser (means-check stretch goal).
- Zmifanva (mhagiwara 2015 → olpa/zmifanva): prior art, Moses SMT, corpus-starved. Study, don't duplicate. Its corpus (CLL/Tatoeba-derived) is eval material.
- Prior corpus: La-Lojban/phrases (preprocessed Lojban sentences for MT exercises).
