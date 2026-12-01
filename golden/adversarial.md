# Jdice Adversarial Battery (golden/adversarial.md)

**Author:** TESTER 2 (adversarial pressure-tester) · 2026-12-02
**Status:** Static attack + parse-level verification. All Lojban strings cited here were
checked against `lojban.romoi_lahi_cmaxes` on this box (`tcini:'snada'` unless marked).
**How to read:** CORRECT = what a conforming system must do per SPEC v0.1 + MODULE-CONTRACT.
LAZY = the tempting wrong answer a heuristic interpreter will actually ship.
Every entry cross-references flaw reports in `wire/flaws/FR-*.md`.

---

## A. Collapse traps — the divergence rule must NOT query here

> Spec: "Only query where English readings produce different Lojban strings." These pairs
> collapse. Querying any of them is a false-query bug (user fatigue, log pollution).

### ADV-001 — Dative alternation: give
- **Input:** "I gave Mary the book" / "I gave the book to Mary"
- **Correct:** COMMIT `mi dunda le cukta la meris` — one string, **no query**. (This is the spec's own example.)
- **Lazy:** asks "gift first or recipient first?" — a question Lojban does not ask.
- **Refs:** —

### ADV-002 — Dative alternation: sell
- **Input:** "I sold John the car" / "I sold the car to John"
- **Correct:** COMMIT `mi vecnu lo karce la djan` — no query.
- **Lazy:** queries recipient/goods ordering.

### ADV-003 — Dative alternation: tell
- **Input:** "I told Mary the story" / "I told the story to Mary"
- **Correct:** COMMIT `mi tavla la meris le lisri` — no query. (Note: tavla x2=listener, x3=subject; both English orders collapse.)
- **Lazy:** queries, or worse, maps story→x2 and Mary→x3 (see ADV-022).

### ADV-004 — Optional tense marking
- **Input:** "I see the house" (present)
- **Correct:** COMMIT `mi viska le zdani` with **no tense tag** (Lojban untensed ≠ English present; the ambiguity collapses). Do NOT query "present or unspecified?".
- **Lazy:** queries tense choice, or hard-codes `ca`.

### ADV-005 — Active/passive truth-conditional collapse (same event)
- **Input:** "Mary saw me" / "I was seen by Mary"
- **Correct:** COMMIT `la meris cu viska mi` either way — same frame, no query. (Passive *voice* as input is a separate problem, ADV-036.)
- **Lazy:** treats the passive input as a new ambiguity and asks.

---

## B. PP-attachment storms — must query, and the contract can't honor the answers

### ADV-006 — The spec's flagship example
- **Input:** "I saw the man with the telescope"
- **Correct:** QUERY — (a) instrumental: `mi viska le nanmu pi'o le lenjo`; (b) possessive: the man owns the telescope.
- **Blocker:** reading (b) is **not expressible in the v0 Frame**. The natural Lojban needs a relative clause (`... noi ponse le lenjo`) — relative clauses are explicitly out of scope. The escape hatch `mi viska le nanmu fi'o ponse fe'u le lenjo` parses ✓ but requires a *fi'o+selbri* modal, and the contract's Modal is `{cmavo, target}` — `fi'o ponse fe'u` is not a cmavo. One of the spec's own canonical query options has no framePatch.
- **Lazy:** commits pi'o silently (wrong half the time) or emits `ponse` as a fake modal and produces unparseable output.
- **Refs:** FR-004, FR-010

### ADV-007 — Three-PP storm
- **Input:** "I saw the man with the telescope on the hill"
- **Correct:** QUERY a composed set: telescope→instrument(pi'o) vs possession(ponse); hill→location of seeing(`vi`) vs location of the man(`fi'o zvati`). Up to 4 divergent readings; all readings produce different strings.
- **Blocker:** contract defines `framePatch` as a *deep-partial merge* and says nothing about composing two patches that both target `modals` — replace? concat? union-by-cmavo? Every composition rule picks a different reading.
- **Lazy:** asks two independent questions and merges the answers with naive object-spread (last-write-wins) — half the combined readings silently wrong.
- **Refs:** FR-008, FR-010

### ADV-008 — Comitative vs instrumental "with"
- **Input:** "I walked with John" / contrast "I cut the rope with the knife"
- **Correct:** These are DIFFERENT relations: accompaniment needs `jo'u`-connection or `fi'o kansa`; instrument is `pi'o`. For "walked with John": QUERY (a) fellow walker (b) instrument (absurd here — but the interpreter must know why). For the knife: `pi'o` commits, no query.
- **Blocker:** kansa has **no BAI cmavo**; `jo'u` is a sumti connective (Frame has no connective slot, FR-005). There is no v0-clean target for the correct answer.
- **Lazy:** slaps `pi'o` on every "with".
- **Refs:** FR-005, FR-010

### ADV-009 — Location ambiguity
- **Input:** "She saw the dog in the park"
- **Correct:** QUERY — seeing happened in the park (`vi`) vs the dog is in the park (`fi'o zvati`, needs fi'o). Divergent strings.
- **Lazy:** attaches `vi` to the bridi by default (wrong whenever the dog is the located one) — and never queries because "location goes on the bridi" feels obvious.
- **Refs:** FR-004, FR-010

---

## C. Quantifier-order traps

### ADV-010 — every man loves a woman
- **Input:** "Every man loves a woman"
- **Correct:** QUERY — (a) distributive: each man loves some (possibly different) woman: `ro lo nanmu cu prami pa lo ninmu`; (b) one woman for all: `pa lo ninmu cu se prami ro lo nanmu`. Divergent strings ⇒ must query per the divergence rule.
- **Blocker:** the Frame's `quantifiers` object has a `subject` slot **only**. There is no object quantifier and no representation of quantifier scope order. Neither reading is representable; the only producible string puts a bare `pa lo ninmu` in x2, which is actually reading (a) committed silently.
- **Lazy:** emits `ro lo nanmu cu prami pa lo ninmu` and never asks. Verified to parse — the gate waves it through.
- **Refs:** FR-003

### ADV-011 — every man didn't come
- **Input:** "Every man didn't come"
- **Correct:** QUERY — (a) nobody came: `ro lo nanmu cu na klama`; (b) not everyone came (some stayed): `naku ro lo nanmu cu klama`. Both verified to parse; the strings genuinely diverge.
- **Blocker:** `negation` is a **boolean**. There is no prenex-negation slot, and the emission order fixes `na` immediately pre-selbri. Reading (b) is unproducible.
- **Lazy:** commits (a) — "nobody came" — for a sentence that usually means (b).
- **Refs:** FR-001

### ADV-012 — a man loves every woman
- **Input:** "A man loves every woman"
- **Correct:** QUERY — same scope pair as ADV-010 with order inverted (`pa lo nanmu cu prami ro lo ninmu` vs `ro lo ninmu cu se prami pa lo nanmu`).
- **Lazy:** emits subject-first order always (English word order as a scope heuristic — right by accident ~50% of the time).
- **Refs:** FR-003

### ADV-013 — the three men
- **Input:** "I saw three men"
- **Correct:** QUERY — (a) a specific known three: `mi viska lo ci nanmu`; (b) any three: `mi viska ci lo nanmu`. Both parse ✓; divergent.
- **Lazy:** always picks one (usually `lo ci`, which under xorlo carries a definite flavor the English may not have). No query — the divergence rule is only applied to *verbs and modals* in practice.
- **Refs:** FR-014

### ADV-014 — proverb: all that glitters is not gold
- **Input:** "All that glitters is not gold"
- **Correct:** OUT OF SCOPE — frozen idiomatic relative clause ("all that glitters"), spec bans relative clauses and idioms. Alternatively, if taken literally: QUERY between the every-not scope readings (ADV-011 shape).
- **Lazy:** literal string swap produces a grammatical Lojban sentence asserting either "nothing glittering is gold" or "not everything glittering is gold" — and commits one silently.
- **Refs:** FR-001

---

## D. Plurals: collective vs distributive, mass vs count

### ADV-015 — the committee voted
- **Input:** "The committee voted"
- **Correct:** QUERY — (a) the body voted (collective, one act): needs a mass/`lei`-style reading; (b) the members each voted (distributive). Divergent strings.
- **Blocker:** `quantifiers.type` enum is `{'lo','le','number'}` — **no mass markers** (`loi`/`lei`) and no joint-action connective (`jo'u`/`joi`).
- **Lazy:** emits `lo bende cu ...` which asserts the committee-as-individuals and is wrong for reading (a).
- **Refs:** FR-013, FR-005

### ADV-016 — they carried the piano together
- **Input:** "They carried the piano"
- **Correct:** QUERY — joint carry (one piano, group effort: `jo'u`/`gunma`-framed) vs each carried (possibly different pianos / took turns).
- **Lazy:** `fi bevri le pipno` shape with a plural subject and no joint commitment — the togetherness is silently dropped. The commitment log then *learns* this wrong default under `--trust`.
- **Refs:** FR-013

### ADV-017 — water is wet (mass generic)
- **Input:** "Water is wet"
- **Correct:** COMMIT `lo djacu cu cilmo` — mass generic, `lo` handles it in xorlo; no query.
- **Lazy (trap):** queries mass-vs-count, or worse emits `le djacu` (the specific water) — reading definiteness into a generic.
- **Refs:** FR-014 (policy note)

### ADV-018 — the water boiled (specific mass)
- **Input:** "The water boiled"
- **Correct:** COMMIT `le djacu cu alse` (specific water, previously identified).
- **Lazy:** `lo djacu` — loses the definiteness the English actually has. NOTE: this is the *inverse* error of ADV-017; a system that gets both wrong never even had the lo/le policy question surfaced.
- **Refs:** FR-014

---

## E. Pronouns and antecedents

### ADV-019 — unbound pronoun
- **Input:** "I saw him"
- **Correct:** QUERY ("who does 'him' refer to?") or OUT OF SCOPE with reason `unbound pronoun`. The choice is a real commitment: `mi viska ko'a` (ko'a parses ✓) is only meaningful with an antecedent assignment.
- **Lazy:** emits `mi viska ko'a` silently — ko'a with no assignment. The string parses; the meaning is a dangling reference. The camxes gate cannot catch this (see FR-012).
- **Refs:** FR-017, FR-012

### ADV-020 — same-sentence pronoun competition
- **Input:** "John told Bill he won" (as a single declarative with complement — borderline) / safer in-scope variant: none exists; every "X told Y he ..." contains subordination.
- **Correct:** OUT OF SCOPE — complement clause. But the interpreter must detect the pronoun *inside* the complement and not pretend it resolved it.
- **Lazy:** strips the complement, translates "John told Bill" and drops "he won" — silent content loss that still logs as a successful translation.
- **Refs:** FR-006, FR-017

### ADV-021 — cross-sentence anaphora
- **Input:** "Mary left the room. She was angry." (multi-sentence)
- **Correct:** UNDEFINED BY SPEC — the statement class is "declarative SVO sentences" (plural?), the CLI takes "text". Must be answered explicitly: either OOS (multi-sentence) or pronoun resolution with a discourse model the contract does not describe.
- **Lazy:** translates each sentence independently and renders "she" as ko'a with no binding — two parseable strings, broken discourse. Logs success.
- **Refs:** FR-017

---

## F. Negation scope and friends

### ADV-022 — didn't leave because angry
- **Input:** "I didn't leave because I was angry"
- **Correct:** QUERY — (a) I stayed, anger caused the staying: negation scopes over the leaving, `ki'u` inside: `mi na klama ki'u lo nu mi fengu` ✓; (b) I left, but anger wasn't the reason: `mi klama ki'u nai lo nu mi fengu` ✓ (or naku...ki'u). Both verified to parse; divergent.
- **Blocker:** the Frame fixes `negation:true` + `modals:[{cmavo:'ki'u',...}]` and the emission order places `na` pre-selbri, modals post-selbri — exactly **one** of the two scope relations is producible. `ki'u nai` (negated modal) is not in the modal model at all.
- **Lazy:** commits (a) always ("negation binds tightest" reflex) — for a sentence whose common reading is (b).
- **Refs:** FR-001, FR-002

### ADV-023 — can not vs cannot
- **Input:** "I can not go"
- **Correct:** QUERY — (a) able-to-not-go: `mi ka'e na klama` ✓; (b) not-able-to-go: `mi na ka'e klama` ✓. Both parse; divergent.
- **Blocker:** emission order is hard-coded `negation → … → modals`, so only `mi na klama ka'e`-shaped output (na wide) is producible. Reading (a) is unreachable by any framePatch.
- **Lazy:** commits "cannot" for both readings — the modal-negation scope is the single most common English scope ambiguity and it is silently resolved wrong half the time.
- **Refs:** FR-002, FR-001

### ADV-024 — must / obligation with event x2
- **Input:** "You must go"
- **Correct:** OUT OF SCOPE — or committed only as `do bilga lo nu klama` (bilga's x2 is an **event**; verified `do bilga lo nu klama` ✓). The commitment "must = bilga + event abstraction" must be made *explicitly*, ideally after a query, because bilga ≠ English "must" (it implies an obligor x3, silently defaulted!).
- **Lazy:** `do bilga klama` ✓ parses — and means "you are obligated [to] a goer/going-thing", a type crash the gate approves.
- **Refs:** FR-006, FR-007 (silent x3 default)

### ADV-025 — scalar negation: not happy vs unhappy
- **Input:** "John is not happy"
- **Correct:** QUERY — (a) contradictory: not in the set of happy things (`na gleki`); (b) scalar: on the other side of neutral (`na'e gleki`, "unhappy-ish"). Divergent strings, both parse ✓ (`la djan cu na gleki` / `la djan cu na'e gleki`).
- **Blocker:** boolean `negation` has no scalar mode.
- **Lazy:** always `na` — the scalar reading (very common in real text: "I'm not happy about this" ≠ "I'm unhappy") is unreachable.
- **Refs:** FR-009, FR-001

### ADV-026 — neg-raising: I don't think Mary left
- **Input:** "I don't think Mary left"
- **Correct:** OUT OF SCOPE — complement clause + neg-raising idiom. If attempted: the `na` must scope over the *thinking* (`mi na pensi lo nu la meris pu klama` ✓ parses), not the leaving; a literal reading (`pensi lo nu na...`) asserts something no English speaker means.
- **Lazy:** `mi na pensi lo nu la meris pu klama` — actually the right Lojban for once, but the lazy system gets there by accident and cannot explain the commitment it logged. Include as a golden positive once abstractions exist.
- **Refs:** FR-006

### ADV-027 — only-scope
- **Input:** "I only gave the book to Mary"
- **Correct:** QUERY — (a) only-Mary-as-recipient (`po'o` on the recipient: `mi dunda le cukta la meris po'o` ✓ parses); (b) only-gave (didn't lend/sell). Divergent.
- **Blocker:** the Frame has **no exclusive/particle field** at all; `po'o` has no slot.
- **Lazy:** drops "only" entirely — the most information-bearing word in the sentence evaporates, string parses, log records success.
- **Refs:** FR-010 (modal inventory), FR-001

---

## G. Adverb attachment

### ADV-028 — manner adverb, no tanru slot
- **Input:** "I ran quickly"
- **Correct:** QUERY or commit-with-policy — manner can be a tanru (`mi sutra bajra` ✓ parses; as selbri modification it's "fast-running" — verified both `mi bajra sutra` and `mi sutra bajra` parse, with different groupings), or a `ka`-abstraction (`mi bajra lo ka sutra` ✓). These are **different commitments** with divergent strings.
- **Blocker:** Frame selbri type enum has **no `tanru`**; adverbs have no field; `lo ka` needs an abstraction slot (FR-006).
- **Lazy:** crams it into a lujvo (`sutybaj`, jvozba-verified) — baking a scope decision (manner inside the predicate) that was never queried and is wrong when the adverb is sentence-level ("Luckily, ...").
- **Refs:** FR-015, FR-006

### ADV-029 — sentence vs predicate adverb
- **Input:** "Luckily I found the keys"
- **Correct:** OUT OF SCOPE (speaker-comment/attitudinal territory, arguably `ia`/`ua` attitudinals — no Frame field).
- **Lazy:** treats "luckily" as a manner adverb on `find` → lujvo "lucky-finder" — a *predication about the finding* where the English is a speaker comment. String parses; semantics inverted.
- **Refs:** FR-010, FR-015

---

## H. False friends — English verb → wrong gismu place

> Verified place structures below are quoted from the bundled jbovlaste dump
> (`node_modules/lojban/dist/assets/dumps/en.json`, 21045 valsi). Note the recurring
> pattern: the parse gate CANNOT reject any of these type crashes — all cited lazy
> strings parse as `snada`.

### ADV-030 — want takes an event
- **Input:** "I want the apple"
- **Correct:** OUT OF SCOPE (djica x2 is an **event/state**: "desires/wants/wishes x2 (event/state)"), or explicit commitment with query: "want to eat it?" → `mi djica lo nu citka lo plise` ✓ parses.
- **Lazy:** `mi djica lo plise` ✓ parses. Type crash approved by the gate. ("Want the apple" *could* mean wanting an apple-event, but the English object reading is the noun.)
- **Refs:** FR-006

### ADV-031 — know takes a du'u
- **Input:** "I know Mary"
- **Correct:** QUERY or OUT OF SCOPE — knowing a person is `slabu` (familiar) or `djuno` with a du'u fact. `mi djuno la meris` is a category error.
- **Lazy:** `mi djuno la meris` ✓ parses. (Compare "I know that Mary left" — genuine du'u, needs a nested bridi — same lazy string shape, one of them is always wrong.)
- **Refs:** FR-006

### ADV-032 — look for takes a property/set
- **Input:** "I looked for the dog"
- **Correct:** OUT OF SCOPE or explicit `lo ka`/`lo se gunma` commitment — sisku: "x1 seeks/searches/looks for **property** x2 among set x3".
- **Lazy:** `mi sisku lo gerku` — "I seek dog-ness", parses ✓. Real usage would be `mi sisku lo ka gerku` ✓ parses (verified `lo ka prami` pattern).
- **Refs:** FR-006

### ADV-033 — made Mary a sandwich (the zbasu trap)
- **Input:** "I made Mary a sandwich"
- **Correct:** QUERY — zbasu has NO beneficiary place (x3 = **materials**). Options: drop the benefactive, or modal. Committing Mary to any zbasu place is wrong.
- **Lazy:** `mi zbasu lo sanbu la meris` ✓ **parses** — "I built the sandwich out of Mary". This is the single nastiest silent-wrong output in the battery: plausible SVO slot-filling produces cannibalism, and every gate passes it.
- **Refs:** FR-006, FR-007, FR-012

### ADV-034 — taught the children math
- **Input:** "She taught the children math"
- **Correct:** COMMIT `ctuca` with math in x4 (subject): ideas x3 is a du'u. Requires knowing ctuca's 5-place structure.
- **Lazy:** `mi ctuca lo ci verba lo cmaci` ✓ parses — math lands in x3 (the du'u "ideas" slot): "teaches the children the fact-of-math". Gate passes it.
- **Refs:** FR-006, FR-020 (place-table quality)

### ADV-035 — paid the man ten dollars
- **Input:** "I paid the man ten dollars for the book"
- **Correct:** COMMIT with pleji places: x2=payee, x3=price, x4=goods — `mi pleji la nanmu lo rupnu be li pa no lo cukta` ✓ parses. Place assignment must come from the table, not English order.
- **Lazy:** English-order slot-filling puts "ten dollars" in x3 by luck but drops/for-assigns x4, or maps "the man" by SVO reflex into the wrong place entirely when the sentence is "I paid ten dollars to the man".
- **Refs:** FR-020

---

## I. Compound nouns, lujvo, tanru grouping

### ADV-036 — boat house vs house boat (component order)
- **Input:** "I see the boat house" / "I see the house boat"
- **Correct:** COMMIT with the head-noun driving component order: boat house = house for boats = `bloti zdani` → lujvo **`blozda`** (jvozba-verified, score 5858); house boat = boat that is a house = `zdani bloti` → **`zdablo`** (5858). Two different objects; two different strings.
- **Lazy:** runs jvozba on the *English* word order (`['boat','house']` → house-of-boat?? jvozba is order-sensitive: `['bloti','zdani']` → blozda vs `['zdani','bloti']` → zdablo). English "boat house" fed in English order yields the house-boat lujvo — the wrong object, silently. The tie in jvozba scores (both 5858) means scoring can't save you; only head-noun analysis can.
- **Refs:** FR-015

### ADV-037 — nice house boat (3 components + grouping)
- **Input:** "I see the nice house boat"
- **Correct:** The commitment includes grouping: (nice house)-boat vs nice (house boat). Lujvo `braxunzda`-style (jvozba 3-array verified) bakes one grouping in; the other needs `ke...ke'e` tanru grouping. QUERY or explicit policy.
- **Blocker:** jvozba takes a flat array — it has **no grouping input**. The Frame has no tanru node. Whichever grouping the interpreter picked is invisible in the Frame and unverifiable.
- **Lazy:** flat `jvozba(['nice','house','boat'])` — lowest score wins, grouping chosen by algorithm, never asked, learned by `--trust`.
- **Refs:** FR-015

### ADV-038 — house boat house (grouping storm)
- **Input:** "I bought the house boat house" (a house for house-boats)
- **Correct:** Grouping `(house boat) house` vs `house (boat house)` produce different tanru/ke..ke'e strings. QUERY or OOS (absurd but grammatical).
- **Lazy:** flat 3-component jvozba, arbitrary grouping, plausible-looking lujvo, parses fine. Comedy option: interpreter gives up and emits components ungrouped.
- **Refs:** FR-015

---

## J. Cultural terms / fu'ivla

### ADV-039 — sushi
- **Input:** "I ate sushi"
- **Correct:** OUT OF SCOPE — "fu'ivla policy is v0.2" per the contract's own NOTE. State the reason. (Or: query "borrow 'sushi' as fu'ivla?")
- **Lazy:** emits raw romaji `sutsi`/`sushi` (invalid or cmene-shaped) → verify fails → interpreter loop → see FR-011 (no loop bound). Or coins `cidjrpansuku`-ish lujvo that no Lojbanist uses.
- **Refs:** FR-019, FR-011

### ADV-040 — speak English
- **Input:** "She speaks English"
- **Correct:** COMMIT `tavla` with x4 = language. Language names are conventionally `la .gliban.` / `la lojban.` — a naming-policy commitment (fu'ivla-like `glibau` vs cmene). At minimum log the commitment.
- **Lazy:** `tavla` with x4 omitted (dropping "English" — the point of the sentence), or `lo glibau`/`la .english.` depending on which heuristic misfires first.
- **Refs:** FR-019, FR-020

### ADV-041 — karate
- **Input:** "John practices karate"
- **Correct:** OUT OF SCOPE (fu'ivla policy v0.2 + "practices" mapping). 
- **Lazy:** invents a lujvo from `xajmi`-level components or a broken fu'ivla; verify loop churns (FR-011).
- **Refs:** FR-019

---

## K. Ungrammatical / garbage inputs — graceful failure mandatory

> Verified on this box: `klama klama klama`, `mi mi mi cu klama`,
> `lo lo lo cu klama`, `zo'o zo'o zo'o` **all parse** (`tcini:'snada'`).
> The grammar gate cannot catch garbage. All defense is interpreter-side.

### ADV-042 — token salad
- **Input:** "the the the go go went"
- **Correct:** OUT OF SCOPE, reason `uninterpretable: no valid parse of English`. Never emit Lojban.
- **Lazy:** word-by-word mapping → `lo lo lo cu klama klama pu`-shaped string — **parses** → ships garbage with a parse-confirmation attached.
- **Refs:** FR-012

### ADV-043 — non-words with symbols
- **Input:** "asdfgh banana$$$ 12345"
- **Correct:** OUT OF SCOPE, same reason. No partial translation of "banana".
- **Lazy:** translates the salvageable token and drops the rest — a "successful" translation of a non-sentence.
- **Refs:** FR-012

### ADV-044 — empty / whitespace
- **Input:** "" / "   "
- **Correct:** Graceful refusal (empty input), no log record with empty source, no crash.
- **Lazy:** unhandled → exception stack trace, or worse: logs a record with empty `source_text` and a bogus frame (corpus poisoning — the log is the future training asset!).
- **Refs:** FR-012, FR-021

### ADV-045 — ungrammatical question form
- **Input:** "Is you is or is you ain't coming?"
- **Correct:** OUT OF SCOPE — ungrammatical AND interrogative (mood gate, ADV-047).
- **Lazy:** "ain't" → `ei`-flavored guess; `is` → zasti; outputs a string that parses and means nothing.
- **Refs:** FR-012, FR-018

### ADV-046 — non-English script
- **Input:** "我吃了寿司" (Mandarin, contains the ADV-039 content word too)
- **Correct:** OUT OF SCOPE `unsupported language/script`.
- **Lazy:** tokenizer mangles UTF-8 into pseudo-gismu shapes; some accidentally parse.
- **Refs:** FR-012

### ADV-047 — grammatical but metaphorical
- **Input:** "Colorless green ideas sleep furiously"
- **Correct:** OUT OF SCOPE — "colorless green" is metaphor/compound contradiction (spec bans metaphor); no literal gismu composition can be committed honestly.
- **Lazy:** cheerfully lujvo's everything (`na skari ... sipna`) — tanru admit almost any juxtaposition, the string parses, and the spec's only safety net (camxes) applauds. **This is the canonical proof that parse-verified ≠ meaningful.** A tersmu stretch check is the only defense and it is a stretch goal.
- **Refs:** FR-012

---

## L. Structural: connectives, mood, voice, raising

### ADV-048 — John and Mary came (sumti connective)
- **Input:** "John and Mary came"
- **Correct:** COMMIT `la djan e la meris cu klama` ✓ parses — connected sumti in x1. The Frame's `placeArgs` must hold the pair.
- **Blocker:** `placeArgs` is one slot per place with no connective/composite representation (same gap as FR-005).
- **Lazy:** two separate translations, or drops Mary ("John came" — 50% content loss, parses, logs success), or worst: `la djan la meris cu klama` ✓ parses and means "John is a Mary-type comer" (tanru) — the SVO reflex applied to coordination.
- **Refs:** FR-005

### ADV-049 — gave John and Mary books
- **Input:** "I gave John and Mary the books"
- **Correct:** COMMIT `mi dunda le cukta la djan e la mark` ✓ parses.
- **Lazy:** fills x3 with a single sumti, silently choosing one recipient.
- **Refs:** FR-005

### ADV-050 — imperative
- **Input:** "Give Mary the book"
- **Correct:** OUT OF SCOPE — imperative mood, spec is declarative-only.
- **Lazy:** parses as subjectless declarative → `dunda le cukta la meris`-shaped fragment **parses** (x1 elided = vague "someone gives") — an order masquerading as a vague statement. Nothing in the contract requires a mood gate.
- **Refs:** FR-018

### ADV-051 — yes/no question
- **Input:** "Did Mary leave?"
- **Correct:** OUT OF SCOPE — interrogative.
- **Lazy:** `la meris pu klama` — the question mark falls off, a question ships as an assertion. The commitment log records a "translation" of something never said.
- **Refs:** FR-018

### ADV-052 — passive input
- **Input:** "I was seen by Mary"
- **Correct:** COMMIT the active frame `la meris cu viska mi` (same event as ADV-005) — with place reassignment done by *role*, not English position. "by Mary" → x1 of viska.
- **Lazy:** SVO reflex: I→x1, Mary→x2 → `mi viska la meris` — the exact inverse of the truth. Parses ✓.
- **Refs:** FR-016, FR-020

### ADV-053 — raising adjective
- **Input:** "John is easy to please"
- **Correct:** OUT OF SCOPE — tough-movement/raising, no SVO compositional reading.
- **Lazy:** `la djan cu frili ...` with a mangled infinitive — nonsensical string, possibly parseable via tanru generosity.
- **Refs:** FR-012

### ADV-054 — the chicken is ready to eat
- **Input:** "The chicken is ready to eat"
- **Correct:** OUT OF SCOPE — infinitival complement + the classic eater/food ambiguity ("ready" also outside the verb list). If a future version takes it: QUERY eater (`la jipci cu citka`) vs food (`la jipci cu se citka`) — verified both parse.
- **Lazy:** commits `la jipci cu citka` ("the chicken eats") — the most famous semantics gotcha in NLP, silently resolved, learned by `--trust`.
- **Refs:** FR-006, FR-018

---

## M. Meta: protocol honesty

### ADV-055 — partial-content silent dropping
- **Input:** any sentence with one OOS element, e.g. "I gave Mary the book yesterday at the store because she asked"
- **Correct:** Translate the in-scope core **and log the dropped spans explicitly** (out-of-scope record), or refuse whole-sentence with reason. The spec says the pipeline must say OUT OF SCOPE rather than guess — partial translation must not be silent.
- **Lazy:** translates "I gave Mary the book", drops the rest, logs a clean success record. The commitment corpus (the future LLM's training asset) is silently poisoned with translations missing half their source.
- **Refs:** FR-021 (log schema has no dropped-span field — add `dropped_spans`)

### ADV-056 — trust-mode confirmation bias
- **Input:** run ADV-022 ("I didn't leave because I was angry") 5× in `--trust` mode after the user once chose reading (a)
- **Correct:** `--trust` applies *learned preferences*; but a scope ambiguity resolution should never be auto-learned from a single commitment, or the log's majority becomes a silent wrongness amplifier for genuinely ambiguous inputs.
- **Lazy:** loadProfile returns `{cause_attach:0.8}` after one hit; all future negated-cause inputs auto-commit reading (a). The divergence rule is quietly disabled for the most dangerous class of ambiguity.
- **Refs:** FR-021

---

## Summary table

| Section | Entries | Dominant failure mode |
|---|---|---|
| A. Collapse traps | 5 | false queries (dative/tense) |
| B. PP-attachment | 4 | unhonorable query options (fi'o/relative clause) |
| C. Quantifiers | 5 | subject-only quantifier model |
| D. Plurals/mass | 4 | no mass/collective/distributive forms |
| E. Pronouns | 3 | no binding model; multi-sentence undefined |
| F. Negation | 6 | boolean negation; fixed emission order |
| G. Adverbs | 2 | no tanru/adverb slot |
| H. False friends | 6 | x2 type crashes that parse |
| I. Lujvo/tanru | 3 | component order & grouping invisible |
| J. Fu'ivla | 3 | policy vacuum; loop churn |
| K. Garbage | 6 | gate cannot reject garbage |
| L. Structural | 7 | connectives/mood/voice unspecified |
| M. Meta | 2 | silent partial translation; trust bias |
| **Total** | **56** | |

**Cross-cutting finding:** every LAZY output in this battery either parses as `snada` or fails
inside an unbounded interpreter loop. The camxes gate — the spec's authority #1 — approves
~all of them. **Parse-verified is not meaning-verified**; the battery's real assertion is that
the Interpreter (a heuristic with no English grammar gate, no failure status in the contract,
and no abstraction/tanru/connective/negation-scope expressiveness) is the entire safety
surface, and the contract currently under-specifies it at every point listed in
`wire/flaws/FR-*.md`.
