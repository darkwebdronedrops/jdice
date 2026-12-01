# Jdice — the Lojban Commitment Engine

English→Lojban translation where every ambiguity the English smuggles in is surfaced as a commitment query, and every commitment is logged as a permanent, re-runnable artifact.

The translator as Socratic interlocutor. The string is the receipt.

- Spec: `spec/SPEC-v0.1.md` (read this first)
- Environment recipes + papercuts: `docs/ENV-NOTES.md`
- Design authority: xorlo register; parse gate: camxes/ilmentufa via the `lojban` npm package; lexicon: jbovlaste/sutysisku de facto definitions.

## Status
v0 build in progress (swarm: 2 coders / 2 testers, file-coordinated).

## Run (target, once built)
```bash
npm install
node src/cli.js "I gave the book to Mary"
node src/cli.js --batch < golden/battery-en.txt
```

## License
MIT. Built on the La-Lojban tooling stack (lojban npm package, camxes/ilmentufa, sutysisku data, vlazba conventions). Zmifanva cited as prior art.
