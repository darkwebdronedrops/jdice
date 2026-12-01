# Module contract v0.1 — both coder agents code against THESE signatures exactly.

All CommonJS (`require`). Node ≥20, no external services, no keys. Errors: throw with message prefixed by stage name, e.g. `throw new Error('generate: unknown selbri type fuivla')`.

## data/gismu.json (extracted table)
```json
[{"word":"klama","args":["x1 comes/goes to x2 from x3 via x4 by means x5"],"places":5,"rafsi":["kla","klam"]}]
```
Extraction is C1's job (`tools/extract-gismu.js`), from `node_modules/lojban/` data files (find the bundled gismu source; jbovlaste-style definition strings are fine).

## Frame (the interchange object)
```js
{
  selbri: { type: 'gismu'|'lujvo'|'fuivla', word: 'klama' },
  placeArgs: [ /* one slot per place; null = elliptically omitted */ 'mi', {description:'...'}, null ],
  quantifiers: { /* optional */ subject: {type:'lo'|'le'|'number', value:3} },
  tense: { /* optional */ time:'past'|'present'|'future', aspect: undefined },
  negation: false,
  modals: [ {cmavo:'pi\u0027o', target:2} ]  // target = place index or 'selbri'
}
```

## Interpreter (C2 owns src/interpreters/)
`async function interpret(englishText, ctx)` →
```js
{ status:'committed', frame }                 // no divergence, or defaults applied
{ status:'queries', queries:[{id, span, question, options:[{label, reveal, framePatch}]}] }
{ status:'out-of-scope', reason }
```
`framePatch` = deep-partial merged into the base frame when the user picks that option.
`ctx = { gismu, commitmentLog, register:'xorlo', mode:'interactive'|'batch' }`.

LLM room (C2): `src/interpreters/llm.js` exports `class LLMBackend { constructor({endpoint, key, model}) }` with `async proposeCandidates(text, hints)` — env vars `JDICE_LLM_ENDPOINT`/`JDICE_LLM_KEY`/`JDICE_LLM_MODEL`, never hardcode, never commit keys. v0 ships the backend class unused; cli runs HumanQueryBackend.

## Generator (C1 owns src/generate.js)
`function generate(frame) → string` — deterministic. Order of emission: negation → tense → quantified sumti in place order → selbri → modals. Lujvo selbri via `lojban.jvozba([...])` (ARRAY arg, lowest score wins — see ENV-NOTES.md). Fu'ivla: type-3 wrapper (`ci'ai`-style) with a NOTE comment in code that fu'ivla policy is v0.2.

## Verifier (C1 owns src/verify.js)
`function verify(jboString) → {ok:boolean, error?:string, tree?:any}` via `lojban.romoi_lahi_cmaxes`. Non-parse = fail, always.

## Commitment log (C2 owns src/commitlog.js)
`function logCommit(record)` → append JSONL to `data/commitments.jsonl`, schema per spec/SPEC-v0.1.md. `function loadProfile()` → aggregates prior commitments into `{instrument_pref:{'with':0.8}, ...}` for the trust-defaults slider (may be minimal in v0: return {}).

## CLI (C1 owns src/cli.js)
Interactive: `node src/cli.js "text"` → queries printed numbered, user answers via stdin, final string + parse confirmation + log write. `--batch`: read lines from stdin/file, emit JSONL results (no stdin questions; unresolved queries logged as `status:'queries'` records). `--trust`: apply learned defaults without asking.

## Divergence rule (both must honor)
Never query where English readings collapse to one Lojban string (dative alternation!). Only query when framePatch alternatives genuinely diverge.
