# Environment notes — verified on this box (2026-12-02)

Node v22.22.0. `npm install lojban` clean (0 vulns). These are the verified recipes and papercuts — coders: read before writing a line.

## Verified API recipes (`const lojban = require('lojban')`)

- Parse (gate): `lojban.romoi_lahi_cmaxes('mi klama do')` → `{tcini: 'snada'|... , 'te spuda': ...}`. `tcini==='snada'` means parsed.
- Syntax tree: `lojban.ilmentufa_exp(text, 'BRISTIRNA')` → `{tcini, 'te spuda'}` (camxes-compatible grammar tree as JSON-ish string).
- Lujvo build: **`jvozba` takes an ARRAY**: `lojban.jvozba(['klama','limna'])` → `[{lujvo:'klalim',score:5878}, ...]`. **Lower score = better** (jvozba convention). String input silently returns `[]` — silent failure, always check.
- Lujvo split: `lojban.jvokaha(lujvo)` / `jvokaha2`.
- Tests: `lojban.xugismu('klama')` → true; `lojban.xulujvo(...)`.
- Rafsi: `lojban.rafsi('klama')` → `{rafsi:['kla','klam'], selrafsi:[]}`.
- Gloss (async): `await lojban.gloss('mi klama do','en',undefined,false)` → array of English glosses.

## Papercuts

1. **Load noise:** requiring the package prints a Cyrillic transliteration poem to stdout (8 lines, package demo). Harmless but pollutes CLI output — account for it in CLI design (banner or suppression attempt).
2. **`selmaho()` crashes** on plain-string input (`Cannot read properties of undefined (reading 'toLowerCase')`) — avoid in v0.
3. **`word()` returned `[]`** for 'klama' in the spike — bundled dictionary lookup may need different args/async; if you need dictionary data, extract the bundled data files from `node_modules/lojban/` directly (find the JSON) or pin the question for the integrator.
4. **Gismu place structures** are NOT exposed cleanly through this API — v0 frame builder needs a place-structure table. Plan: extract gismu+definition+args from the package data dir or jbovlaste export into `data/gismu.json` (one-time extraction script under `test/` or `tools/`, output committed).

## Prior art to consult (do not reimplement)

- vlazba (Rust, La-Lojban/vlazba): reference jvozba scoring.
- tersmu: semantic parse — stretch means-check.
- Zmifanva (olpa/zmifanva): Moses SMT, corpus-starved; study its corpus (CLL/Tatoeba) for eval material.
