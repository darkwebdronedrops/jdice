# Jdice — the Lojban Commitment Engine

English→Lojban translation where every ambiguity the English smuggles in is surfaced as a commitment query, and every commitment is logged as a permanent, re-runnable artifact.

The translator as Socratic interlocutor. The string is the receipt.

## Status (v0.2 — ship gate green)
- Acceptance battery: **33/33 certain cases pass** (20 clean committed, 3 query cases, 10 out-of-scope); 20/27 uncertain stretch cases; 7 advisory fails are battery-side tense-style variants or v0.3 machinery (copular `me`, benefactives, connectives, locative modal choice).
- Pipeline: interpreter (human query backend) → frame builder → deterministic generator → camxes parse gate (hardened against junk tokens) → commitment JSONL log.
- Spec: `spec/SPEC-v0.1.md` + `spec/SPEC-v0.2-amendments.md` (integrator rulings). Emission surface: `docs/CANONICAL-EMISSION.md`.
- Design authority: xorlo register; lexicon: jbovlaste/sutysisku (1,342 gismu extracted, `data/gismu.json`).

## Run
```bash
npm install
node src/cli.js "I gave the book to Mary"          # interactive
node src/cli.js "I saw the man with the telescope" # asks: pi'o or ponse?
echo "Mary loves the house" | node src/cli.js --batch
node test/run-golden.js                            # acceptance battery
node tools/tally-shipgate.js                       # integrator tally
```

## The LLM room
`src/interpreters/llm.js` — `LLMBackend` class, OpenAI-compatible chat shape, env-configured:
`JDICE_LLM_ENDPOINT`, `JDICE_LLM_KEY`, `JDICE_LLM_MODEL`. Never hardcode keys.
The corpus a future model learns from ships in-repo: `golden/` (60-case battery + 56-case adversarial battery), `data/gismu.json`, and commitment logs (`data/commitments.jsonl`, `wire/golden-commitments-*.jsonl`).

## Credits & prior art
Built on the La-Lojban tooling stack: the [`lojban`](https://github.com/La-Lojban/lojban) npm package (cmaxes/ilmentufa parsing, jvozba lujvo, jbovlaste lexicon), [la sutysisku](https://la-lojban.github.io/sutysisku/en/) (dictionary reference), [vlazba](https://github.com/La-Lojban/vlazba) (lujvo scoring), [tersmu](https://github.com/La-Lojban/tersmu) (semantic parse, v0.3 means-check). [Zmifanva](https://github.com/olpa/zmifanva) (Hagiwara 2015) cited as prior art — corpus-starved SMT; Jdice replaces the guessing with queries and adds a machine-checkable gate.

Built by the Kimi swarm for Entaris. Design dialogue: Entaris + Echo. Swarm: 4 agents + integration fixer, file-coordinated (DRIFT wire discipline).
