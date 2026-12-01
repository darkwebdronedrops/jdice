---
id: FR-006
title: Quantifier enum (lo|le|number) is not xorlo — ro/su'o/no/za'u/re and scope order missing
severity: MAJOR
stage: contract
---

# Description

The contract defines `quantifiers: {subject: {type:'lo'|'le'|'number', value:3}}`.
That is a two-article-plus-numeral model, not the xorlo register the spec names as
authority. Missing, all of which appear in the battery's quantifier section:

- existential `su'o lo` ("a man", G026)
- universal `ro lo` ("every man", G041, G044, G048)
- zero `no lo` ("nobody", G042)
- comparative `za'u re lo` ("more than two men", G050), `me'i ro lo` ("few men", G047)
- bare cardinals `re lo` ("two men", G045, G046)

Second, deeper gap: **scope order**. G041 ("Every man loves a woman") and G048
("Every student read two books") are ambiguity-carriers precisely because quantifier
order changes the string (`ro lo nanmu cu prami su'o lo ninmu` vs
`su'o lo ninmu cu se prami ro lo nanmu`). A `{subject: {...}}` bag has no order to
permute — the frame can't even REPRESENT the two candidate strings, let alone query
between them.

# Minimal repro

`{ro lo tadni pu tcidu re lo cukta}` (same two books, all students) vs
`{re lo cukta cu se tcidu ro lo tadni}` (two books each) — different strings, same
English, and no arrangement of `{subject:{}, ...}` fields distinguishes them.

# Suggested direction

1. Extend quantifier type enum: `'lo'|'le'|'su_o'|'ro'|'no'|'za_u'|'me_i'|'number'`
   (or store the raw cmavo), per-sumti, not just subject.
2. Add explicit scope serialization: since the generator emits sumti in place order
   and Lojban fixes scope by surface order, document that quantifier scope in v0 =
   surface order of the emitted sumti, and the frame builder orders sumti per the
   committed reading. This is defensible xorlo and keeps the Frame flat — say so in
   the contract so coders don't build a prenex they were never asked for.
3. Update the `data/gismu.json` note: none needed for this flaw.
