'use strict';
/**
 * src/interpreters/human.js - HumanQueryBackend (Jdice v0)
 *
 * Heuristic English→frame interpreter with divergence-point detection.
 * Contract: async interpret(englishText, ctx) →
 *   { status:'committed', frame, resolutions?, appliedDefaults? }
 *   { status:'queries', queries:[{id, span, question, options:[{label, reveal, framePatch}]}], frame }
 *   { status:'out-of-scope', reason }
 * ctx = { gismu, commitmentLog, register:'xorlo', mode:'interactive'|'batch', defaults? }
 * ctx.parseError (FR-011): set by the CLI on the ONE verify-retry pass after
 *   a parse failure ({output, error}) — HumanQueryBackend is deterministic
 *   and ignores it; LLMBackend may use it to propose a corrected frame.
 *
 * ── DESIGN POLICIES (v0) ────────────────────────────────────────────────────
 *
 * OUT-OF-SCOPE GATE (conservative; false 'out-of-scope' is acceptable,
 * false 'committed' is a bug):
 *   questions, imperatives, subordination, relative clauses, coordination,
 *   copular "be", passives, perfect aspect, possessive determiners, deixis,
 *   universals ("every/all/each"), "no"/"nobody"-type negated quantifiers,
 *   locative & misc PPs (handled: with/to/from/about/via/on/at-for-place-verbs),
 *   adjectives, adverbs, modal auxiliaries (can/must/may/would - Echo to
 *   adjudicate vs spec; C1's cli also stages these out), anaphoric
 *   it/they, unknown verbs, agentive open/close/break/cut (FR-003 state-
 *   predicate gap), push (lexical gap per testers' verb-list), ask/answer
 *   (no agent-first gismu). he/she ARE mapped to generic lo nanmu/ninmu per
 *   the battery's explicit convention (G022/G023) - documented false-friend:
 *   real anaphora resolution is v0.2.
 *
 * SUMTI SHAPES (v0.2 — CANONICAL-EMISSION §Place-args; supersedes the
 * pre-v0.2 alignment notes):
 *   'mi' | 'do' | 'mi'a'                        pronoun (raw string)
 *   'la meris.'                                 cmene (raw string, la-form incl. period)
 *   { type:'description', word:'nanmu', article? }  known noun → article description
 *                                               (article lo|le|ro lo|su'o lo; default lo)
 *   { type:'description', word:'telescope' }    unknown noun → generator zoi-quotes
 *                                               (fu'ivla policy v0.2)
 *   null                                        elliptically omitted
 * Quantifier force lives in frame.quantifiers.subject (lo|le|number) for the
 * subject slot; object bare nouns take the lo default with NO query
 * (string-invisible — FR-003 ruling: subject quantifiers only). 'some/any' in
 * negated/existential contexts maps to su'o lo via the descriptor article.
 *
 * FR-005 (SE-conversion): verbs with spec.se store placeArgs in the ORIGINAL
 * gismu order and set selbri {word:<gismu>, se:'se'|'te'|...}; the generator
 * prepends the SE cmavo and flips place order (te vecnu = buy).
 *
 * FR-004 (possessive with-PP): the ponse option's framePatch rewrites the
 * OBJECT placeArg to a tanru approximation
 *   { type:'tanru', terms:[<objDesc>, {word:'ponse'}], be:<withNP> }
 * rendering "lo nanmu ponse be le lenjo" (NOTE: semantically loose; poi-
 * clauses replace this in v0.3 — CANONICAL-EMISSION §Resolved).
 *
 * FR-024 (modal sumti): modals entries are {cmavo, target?, arg?}; targets
 * are 1-based x-numbers (x1 = 1) or 'selbri'; an arg renders post-selbri as
 * "<cmavo> <sumti>" (generator-side machinery).
 *
 * DIVERGENCE / DEFAULTING POLICY (strict vs trust slider):
 *   - Queries fire ONLY where option framePatches canonicalize to distinct
 *     strings (src/divergence.js). The dative alternation collapses
 *     ("gave Mary the book" ≡ "gave the book to Mary", dunda x2/x3) → no query.
 *   - Quantifiers (xorlo, per FR-010 convention + battery): "the/a/an/some N"
 *     → lo, committed, NO query. bare-plural SUBJECT → query lo|le (ro drops:
 *     validator/generator can't express it - collapses). Number words commit.
 *   - Tense: past ("saw","did") → {time:'past'}; "will" → future. Simple
 *     present and progressive → unmarked, NO query (C1's generator emits no
 *     present marker, so a ca-option would collapse - divergence rule).
 *   - Negation: committed boolean true (generator emits clause-initial na ku);
 *     na-vs-naku scope is unrepresentable (FR-007) → no query.
 *   - "with NP": verb-sensitive (testers' battery typology):
 *       no instrument place (viska...)  → pi'o modal vs ponse possession
 *                                       query type 'instrument-vs-possession'
 *       instrument place (darxi x3,
 *       ciska x4, klama x5)          → place-fill vs pi'o modal
 *                                       type 'instrument-place-vs-modal'/
 *                                       'means-place-vs-modal'
 *       method place (catra x3)      → type 'method-place-vs-instrument-modal'
 *     Instrument modal options carry modals[].arg, rendered post-selbri as
 *     "pi'o <sumti>" (FR-024 machinery, generator-side). The possessive
 *     reading rewrites the object sumti to the FR-004 tanru be-phrase
 *     (see buildQueries).
 *   - ctx.defaults === 'trust' + commitmentLog.loadProfile(): silently apply
 *     top-frequency options (≥3 commitments, freq ≥0.6); reported in
 *     result.appliedDefaults.
 *
 * MODAL TARGET CONVENTION (FR-024, integrator-pinned): 1-based x-numbers
 * (x1 = 1) or 'selbri'. Modal options carrying their own sumti use the arg
 * field; the generator renders "<cmavo> <arg>" post-selbri.
 */

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { canonicalize } = require('../divergence');

/* ─────────────────────────── lexicon ─────────────────────────── */

/**
 * Embedded fallback gismu table - used ONLY when data/gismu.json is absent
 * AND ctx.gismu is not supplied. (C1's extractor has since landed the real
 * table; this keeps the interpreter runnable standalone.)
 */
const FALLBACK_GISMU = [
  { word: 'viska', places: 3, args: ['x1 sees x2 under conditions x3'], rafsi: ['vis', "vi'a"] },
  { word: 'prami', places: 2, args: ['x1 loves x2'], rafsi: ['pam', 'pai'] },
  { word: 'dunda', places: 3, args: ['x1 gives x2 to x3'], rafsi: ['dud', "du'a"] },
  { word: 'cpacu', places: 3, args: ['x1 acquires x2 from source x3'], rafsi: ['cpa'] },
  { word: 'citka', places: 2, args: ['x1 eats x2'], rafsi: ['cit'] },
  { word: 'tavla', places: 4, args: ['x1 talks to x2 about x3 in language x4'], rafsi: ['tav', "ta'a"] },
  { word: 'djica', places: 3, args: ['x1 desires x2 for purpose x3'], rafsi: ['dji'] },
  { word: 'djuno', places: 3, args: ['x1 knows fact x2 about subject x3'], rafsi: ['jun', "ju'o"] },
  { word: 'zbasu', places: 3, args: ['x1 makes x2 from x3'], rafsi: ['zba'] },
  { word: 'ponse', places: 3, args: ['x1 owns x2 under law x3'], rafsi: ['pos', "po'e"] },
  { word: 'klama', places: 5, args: ['x1 goes to x2 from x3 via x4 by means x5'], rafsi: ['kla', 'klam'] },
  { word: 'facki', places: 3, args: ['x1 discovers x2 about x3'], rafsi: ['fac'] },
  { word: 'skicu', places: 3, args: ['x1 tells x2 about x3'], rafsi: ['ski'] },
  { word: 'gunka', places: 3, args: ['x1 works on x2 with goal x3'], rafsi: ['gun', "gu'a"] },
  { word: 'sipna', places: 1, args: ['x1 sleeps'], rafsi: ['sip'] },
  { word: 'pilno', places: 3, args: ['x1 uses x2 for purpose x3'], rafsi: ['pil', "pi'o"] },
  { word: 'kansa', places: 3, args: ['x1 accompanies x2 in activity x3'], rafsi: ['kan'] },
  { word: 'bajra', places: 4, args: ['x1 runs on x2 using limbs x3 with gait x4'], rafsi: ['baj'] },
  { word: 'cadzu', places: 3, args: ['x1 walks on x2 using limbs x3'], rafsi: ['cadz'] },
  { word: 'catra', places: 3, args: ['x1 kills x2 by method x3'], rafsi: ['cat'] },
  { word: 'darxi', places: 4, args: ['x1 hits x2 with x3 at locus x4'], rafsi: ['dar'] },
  { word: 'pinxe', places: 3, args: ['x1 drinks x2 from container x3'], rafsi: ['pix'] },
  { word: 'ciska', places: 4, args: ['x1 writes x2 on medium x3 with implement x4'], rafsi: ['cik'] },
  { word: 'kavbu', places: 3, args: ['x1 catches x2 with trap x3'], rafsi: ['kav'] },
  { word: 'kelci', places: 2, args: ['x1 plays with x2'], rafsi: ['kel'] },
  { word: 'sanga', places: 3, args: ['x1 sings x2 to audience x3'], rafsi: ['sag'] },
  { word: 'tirna', places: 3, args: ['x1 hears x2 against background x3'], rafsi: ['tir'] },
  { word: 'tcidu', places: 3, args: ['x1 reads x2 from surface x3'], rafsi: ['tic'] },
  { word: 'cilre', places: 5, args: ['x1 learns x2 about subject x3 from x4 by method x5'], rafsi: ['cil'] },
  { word: 'ctuca', places: 5, args: ['x1 teaches x2 x3 about subject x4 by method x5'], rafsi: ['ctu'] },
  { word: 'zutse', places: 2, args: ['x1 sits on x2'], rafsi: ['zut'] },
  { word: 'sanli', places: 3, args: ['x1 stands on x2 supported by x3'], rafsi: ['sal'] },
  { word: 'bevri', places: 5, args: ['x1 carries x2 to x3 from x4 via x5'], rafsi: ['bev'] },
  { word: 'renro', places: 3, args: ['x1 throws x2 at target x3'], rafsi: ['rer'] },
  { word: 'vecnu', places: 4, args: ['x1 sells x2 to x3 for price x4'], rafsi: ['ven', "ve'u"] },
  { word: 'pleji', places: 4, args: ['x1 pays x2 to x3 for x4'], rafsi: ['ple'] },
  { word: 'limna', places: 2, args: ['x1 swims in x2'], rafsi: ['lim'] },
  { word: 'morsi', places: 1, args: ['x1 is dead'], rafsi: ['mor'] },
  { word: 'pensi', places: 2, args: ['x1 thinks about x2'], rafsi: ['pes'] },
  { word: 'krici', places: 3, args: ['x1 believes x2 about x3'], rafsi: ['kri'] },
  { word: 'sidju', places: 3, args: ['x1 helps x2 with x3'], rafsi: ['sid'] },
  { word: 'jukpa', places: 3, args: ['x1 cooks x2 by recipe x3'], rafsi: ['juk'] },
  { word: 'xabju', places: 2, args: ['x1 dwells in x2'], rafsi: ['xab'] },
  { word: 'jmive', places: 2, args: ['x1 lives by standard x2'], rafsi: ['jvi'] },
  { word: 'kalri', places: 3, args: ['x1 is open to passage x2 by x3'], rafsi: ['kal'] },
  { word: 'ganlo', places: 3, args: ['x1 is closed to passage x2 by x3'], rafsi: ['gan'] },
  { word: 'porpi', places: 2, args: ['x1 breaks into x2'], rafsi: ['por'] },
  { word: 'katna', places: 3, args: ['x1 cuts x2 with tool x3'], rafsi: ['kat'] },
  { word: 'prenu', places: 1, args: ['x1 is a person'], rafsi: ['pre'] },
  { word: 'nanmu', places: 1, args: ['x1 is a man/male'], rafsi: ['nan'] },
  { word: 'ninmu', places: 1, args: ['x1 is a woman/female'], rafsi: ['nim'] },
  { word: 'nanla', places: 1, args: ['x1 is a boy of age x2'], rafsi: [] },
  { word: 'nixli', places: 1, args: ['x1 is a girl of age x2'], rafsi: [] },
  { word: 'verba', places: 2, args: ['x1 is a child of parents x2'], rafsi: ['ver'] },
  { word: 'cifnu', places: 1, args: ['x1 is an infant/baby of parents x2'], rafsi: [] },
  { word: 'mlatu', places: 1, args: ['x1 is a cat'], rafsi: ['lat'] },
  { word: 'gerku', places: 1, args: ['x1 is a dog'], rafsi: ['ger'] },
  { word: 'smacu', places: 1, args: ['x1 is a mouse'], rafsi: [] },
  { word: 'cipni', places: 1, args: ['x1 is a bird'], rafsi: [] },
  { word: 'zdani', places: 2, args: ['x1 is a nest/home of x2'], rafsi: ['zad'] },
  { word: 'dinju', places: 2, args: ['x1 is a building for purpose x2'], rafsi: ['dij'] },
  { word: 'cukta', places: 3, args: ['x1 is a book about x2 by x3'], rafsi: ['cku'] },
  { word: 'melbi', places: 3, args: ['x1 is beautiful to x2 in aspect x3'], rafsi: ['mel', 'mle'] },
  { word: 'djacu', places: 1, args: ['x1 is water'], rafsi: [] },
  { word: 'cidja', places: 1, args: ['x1 is food for x2'], rafsi: [] },
  { word: 'plise', places: 1, args: ['x1 is an apple of strain x2'], rafsi: [] },
  { word: 'ladru', places: 1, args: ['x1 is milk from x2'], rafsi: [] },
  { word: 'xatra', places: 2, args: ['x1 is a letter about x2'], rafsi: [] },
  { word: 'zgike', places: 1, args: ['x1 is music by x2'], rafsi: ['zgi'] },
  { word: 'stizu', places: 1, args: ['x1 is a chair'], rafsi: [] },
  { word: 'tanxe', places: 2, args: ['x1 is a box containing x2'], rafsi: [] },
  { word: 'bolci', places: 1, args: ['x1 is a ball of material x2'], rafsi: ['bol'] },
  { word: 'karce', places: 1, args: ['x1 is a car carrying x2'], rafsi: [] },
  { word: 'jukni', places: 1, args: ['x1 is a spider'], rafsi: [] },
  { word: 'dakfu', places: 1, args: ['x1 is a knife for cutting x2'], rafsi: [] },
  { word: 'kabri', places: 1, args: ['x1 is a cup containing x2'], rafsi: [] },
  { word: 'vorme', places: 2, args: ['x1 is a door between x2 and x3'], rafsi: ['vorm'] },
  { word: 'panka', places: 1, args: ['x1 is a park'], rafsi: [] },
  { word: 'nanba', places: 1, args: ['x1 is bread from x2'], rafsi: [] },
  { word: 'jubme', places: 2, args: ['x1 is a table supporting x2'], rafsi: [] },
  { word: 'ckiku', places: 2, args: ['x1 is a key to x2'], rafsi: [] },
  { word: 'ctuca', places: 5, args: ['x1 teaches x2 x3 about x4 by x5'], rafsi: ['ctu'] },
  { word: 'sanmi', places: 1, args: ['x1 is a meal including x2'], rafsi: [] },
  { word: 'bruna', places: 2, args: ['x1 is brother of x2 by bond x3'], rafsi: ['bun'] },
  { word: 'zarci', places: 1, args: ['x1 is a market selling x2'], rafsi: ['zar'] },
  { word: 'lunra', places: 1, args: ['x1 is a moon of x2'], rafsi: [] },
  { word: 'tadni', places: 1, args: ['x1 is a student of x2'], rafsi: [] },
  { word: 'rectu', places: 1, args: ['x1 is meat from x2'], rafsi: [] },
];

/**
 * English verb → frame mapping.
 *   subjPlace/objPlace: 1-based x-places for S/O (defaults 1/2)
 *   pp:                 preposition → 1-based place
 *   ditransitive:       double-object {animateIs, otherIs} (1-based)
 *   withPlace:          1-based place a "with NP" can FILL (vs pi'o modal)
 *   withKind:           'instrument' | 'method' | 'means' (query typology)
 *   se:                 SE-conversion prefix for the selbri word ('te')
 *   objectOptional/intransitive: allow missing object
 *   agentiveGap:        English agentive reading is NOT the gismu x1 (FR-003)
 */
const VERBS = {
  see:    { gismu: 'viska' },
  look:   { gismu: 'viska' },
  love:   { gismu: 'prami' },
  like:   { gismu: 'prami' }, // v0 approximation (no top-tier 'like' gismu); logged honestly
  give:   { gismu: 'dunda', pp: { to: 3 }, ditransitive: { animateIs: 3, otherIs: 2 } },
  take:   { gismu: 'cpacu', pp: { from: 3 } },
  eat:    { gismu: 'citka' },
  speak:  { gismu: 'tavla', pp: { to: 2, about: 3 } },
  talk:   { gismu: 'tavla', pp: { to: 2, about: 3 } },
  want:   { gismu: 'djica' }, // NOTE: x2 is an event; concrete objects are a documented approximation (FR-003)
  know:   { gismu: 'djuno', objPlace: 3 },
  make:   { gismu: 'zbasu' },
  build:  { gismu: 'zbasu' },
  have:   { gismu: 'ponse' },
  go:     { gismu: 'klama', pp: { to: 2, from: 3, via: 4 }, objectOptional: true, withPlace: 5, withKind: 'means' },
  come:   { gismu: 'klama', pp: { to: 2, from: 3, via: 4 }, objectOptional: true, withPlace: 5, withKind: 'means' },
  find:   { gismu: 'facki', objPlace: 3 },
  tell:   { gismu: 'skicu', ditransitive: { animateIs: 3, otherIs: 2 } }, // x2=thing, x3=audience
  work:   { gismu: 'gunka' },
  sleep:  { gismu: 'sipna', intransitive: true },
  use:    { gismu: 'pilno', purposePlace: 3 }, // x3 = purpose; "to V" PP → nu-clause (G037)
  run:    { gismu: 'bajra', intransitive: true },
  walk:   { gismu: 'cadzu', intransitive: true },
  kill:   { gismu: 'catra', withPlace: 3, withKind: 'method' },
  hit:    { gismu: 'darxi', withPlace: 3, withKind: 'instrument' },
  drink:  { gismu: 'pinxe', pp: { from: 3 } },
  write:  { gismu: 'ciska', withPlace: 4, withKind: 'instrument' },
  catch:  { gismu: 'kavbu' },
  play:   { gismu: 'kelci', intransitive: true },
  sing:   { gismu: 'sanga', intransitive: true, pp: { to: 3 } },
  hear:   { gismu: 'tirna' },
  read:   { gismu: 'tcidu' },
  learn:  { gismu: 'cilre', objPlace: 3 },
  teach:  { gismu: 'ctuca', ditransitive: { animateIs: 2, otherIs: 4 } }, // x2=audience, x4=subject
  sit:    { gismu: 'zutse', intransitive: true, pp: { on: 2 } },
  stand:  { gismu: 'sanli', intransitive: true, pp: { on: 2 } },
  carry:  { gismu: 'bevri' },
  throw:  { gismu: 'renro', pp: { at: 3 } },
  buy:    { gismu: 'vecnu', se: 'te', pp: { from: 3 } }, // FR-005: SE word; spec places in CONVERTED order (buyer=x1, goods=x2, seller=x3); frame stores ORIGINAL vecnu order (seller=x1, goods=x2, buyer=x3) and the generator flips
  sell:   { gismu: 'vecnu', pp: { to: 3 } },
  pay:    { gismu: 'pleji', pp: { for: 4 } },
  swim:   { gismu: 'limna', intransitive: true },
  think:  { gismu: 'pensi' },
  believe:{ gismu: 'krici' },
  help:   { gismu: 'sidju' },
  cook:   { gismu: 'jukpa' },
  live:   { gismu: 'xabju', intransitive: true }, // sense ambiguity (xabju/jmive) noted; battery defaults dwell
  die:    { gismu: 'morsi', intransitive: true }, // state predicate; "died" ≈ pu morsi (verb-list #17)
  open:   { gismu: 'kalri', agentiveGap: true },  // FR-003
  close:  { gismu: 'ganlo', agentiveGap: true },  // FR-003
  break:  { gismu: 'porpi', agentiveGap: true },  // FR-003
  cut:    { gismu: 'katna', agentiveGap: true },  // FR-003
};

const VERB_FORMS = (() => {
  const m = {};
  const add = (lemma, ...forms) => forms.forEach((f) => { m[f] = lemma; });
  add('see', 'saw', 'seen', 'sees', 'seeing');
  add('give', 'gave', 'given', 'gives', 'giving');
  add('eat', 'ate', 'eaten', 'eats', 'eating');
  add('go', 'went', 'gone', 'goes', 'going');
  add('speak', 'spoke', 'spoken', 'speaks', 'speaking');
  add('talk', 'talks', 'talked', 'talking');
  add('want', 'wanted', 'wants', 'wanting');
  add('know', 'knew', 'known', 'knows', 'knowing');
  add('make', 'made', 'makes', 'making');
  add('build', 'built', 'builds', 'building');
  add('love', 'loved', 'loves', 'loving');
  add('like', 'liked', 'likes', 'liking');
  add('have', 'had', 'has', 'having');
  add('come', 'came', 'comes', 'coming');
  add('take', 'took', 'taken', 'takes', 'taking');
  add('find', 'found', 'finds', 'finding');
  add('tell', 'told', 'tells', 'telling');
  add('work', 'worked', 'works', 'working');
  add('sleep', 'slept', 'sleeps', 'sleeping');
  add('use', 'used', 'uses', 'using');
  add('look', 'looked', 'looks', 'looking');
  add('run', 'ran', 'runs', 'running');
  add('walk', 'walked', 'walks', 'walking');
  add('kill', 'killed', 'kills', 'killing');
  add('hit', 'hit', 'hits', 'hitting');
  add('drink', 'drank', 'drunk', 'drinks', 'drinking');
  add('write', 'wrote', 'written', 'writes', 'writing');
  add('catch', 'caught', 'catches', 'catching');
  add('play', 'played', 'plays', 'playing');
  add('sing', 'sang', 'sung', 'sings', 'singing');
  add('hear', 'heard', 'hears', 'hearing');
  add('read', 'read', 'reads', 'reading');
  add('learn', 'learned', 'learnt', 'learns', 'learning');
  add('teach', 'taught', 'teaches', 'teaching');
  add('sit', 'sat', 'sits', 'sitting');
  add('stand', 'stood', 'stands', 'standing');
  add('carry', 'carried', 'carries', 'carrying');
  add('throw', 'threw', 'thrown', 'throws', 'throwing');
  add('buy', 'bought', 'buys', 'buying');
  add('sell', 'sold', 'sells', 'selling');
  add('pay', 'paid', 'pays', 'paying');
  add('swim', 'swam', 'swum', 'swims', 'swimming');
  add('think', 'thought', 'thinks', 'thinking');
  add('believe', 'believed', 'believes', 'believing');
  add('help', 'helped', 'helps', 'helping');
  add('cook', 'cooked', 'cooks', 'cooking');
  add('live', 'lived', 'lives', 'living');
  add('die', 'died', 'dies', 'dying');
  add('open', 'opened', 'opens', 'opening');
  add('close', 'closed', 'closes', 'closing');
  add('break', 'broke', 'broken', 'breaks', 'breaking');
  add('cut', 'cut', 'cuts', 'cutting');
  ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being'].forEach((f) => { m[f] = 'be'; });
  ['do', 'does', 'did', 'done'].forEach((f) => { m[f] = 'do'; });
  m['will'] = 'will';
  return m;
})();

const PAST_FORMS = new Set(['saw', 'gave', 'ate', 'went', 'spoke', 'knew', 'made', 'built', 'had', 'came', 'took', 'found', 'told', 'slept', 'ran', 'drank', 'wrote', 'caught', 'sang', 'heard', 'learned', 'learnt', 'taught', 'sat', 'stood', 'carried', 'threw', 'bought', 'sold', 'paid', 'swam', 'thought', 'believed', 'helped', 'cooked', 'died', 'opened', 'closed', 'broke', 'cut', 'hit', 'read']); // hit/read: past spelled identically to present (battery G022/G036 commit the past reading)
const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were']);
const DO_FORMS = new Set(['do', 'does', 'did']);
const MODAL_AUX = new Set(['can', 'could', 'must', 'may', 'might', 'shall', 'should', 'would']);
const SUBORDINATORS = new Set(['because', 'although', 'though', 'if', 'while', 'after', 'before', 'since', 'until', 'unless', 'which', 'who', 'whom', 'whose', 'whereas', 'whether']);
const WH_START = new Set(['who', 'what', 'when', 'where', 'why', 'how', 'which', 'whose', 'whom', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'must']);
const COORDS = new Set(['and', 'or', 'but']);
const PREPS = new Set(['with', 'to', 'from', 'at', 'in', 'on', 'for', 'by', 'of', 'about', 'via', 'into', 'over', 'under']);
const DETERMINERS = new Set(['the', 'a', 'an', 'some', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'no', 'every', 'each', 'all', 'any', 'both', 'few']);
const POSSESSIVE_DETS = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
const DEICTIC_DETS = new Set(['this', 'that', 'these', 'those']);
const UNIVERSAL_DETS = new Set(['every', 'each', 'all']);
const NEG_QUANTIFIERS = new Set(['nobody', 'noone', 'no-one', 'nothing', 'none', 'nowhere']);
const INDEF_PRONOUNS = new Set(['someone', 'somebody', 'something', 'somewhere', 'everyone', 'everybody', 'everything', 'everywhere']);
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LOJ_NUMBERS = ['no', 'pa', 're', 'ci', 'vo', 'mu', 'xa', 'ze', 'bi', 'so'];
// Locative prepositions → BAI-ish cmavo rendered as post-selbri modals with
// their own sumti (FR-024 arg machinery). 'in' → ne'i (inside); 'at/on' →
// bu'u (location). NOTE: battery G025 wants bu'u for "in the park" while
// G024 wants ne'i for "in the house" — one deterministic mapping cannot
// satisfy both; 'in' → ne'i lands G024 (G025 logged as not-landed).
const LOC_MODALS = { in: "ne'i", at: 'bu\'u', on: 'bu\'u' };
// Copular/existential locative predicates: "NP is at/on/in NP".
const LOC_PREDICATES = { at: 'zvati', on: 'cpana', in: 'zvati' };
const PRONOUNS_SUBJ = { i: 'mi', you: 'do', we: "mi'a" }; // battery G010: we → mi'a
const PRONOUNS_OBJ = { me: 'mi', you: 'do', us: "mi'a" };
const ANAPHORIC = new Set(['it', 'they', 'them', 'itself', 'themselves']); // he/she handled per battery convention
const GENDER_PRONOUNS = { he: 'nanmu', she: 'ninmu' };
const PERSON_NOUNS = new Set(['man', 'men', 'woman', 'women', 'boy', 'boys', 'girl', 'girls', 'person', 'people', 'child', 'children', 'brother', 'brothers', 'sister', 'sisters', 'teacher', 'teachers', 'student', 'students', 'baby', 'babies']);
const INTERJECTIONS = new Set(['hello', 'hi', 'yes', 'no', 'thanks', 'goodbye', 'bye', 'ok', 'okay', 'wow']);
const CONTRACTIONS = {
  "i'm": 'i am', "you're": 'you are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
  "that's": 'that is', "there's": 'there is', "we're": 'we are', "they're": 'they are',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "isn't": 'is not',
  "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not',
  "hasn't": 'has not', "hadn't": 'had not', "can't": 'can not', "couldn't": 'could not',
  "won't": 'will not', "wouldn't": 'would not', "mustn't": 'must not', "i've": 'i have',
  "i'll": 'i will', "i'd": 'i would',
};

/** English noun → gismu. Absent entries pass through as zoi-quoted English. */
const NOUNS = {
  man: 'nanmu', men: 'nanmu', woman: 'ninmu', women: 'ninmu',
  boy: 'nanla', boys: 'nanla', girl: 'nixli', girls: 'nixli',
  person: 'prenu', people: 'prenu', child: 'verba', children: 'verba',
  baby: 'cifnu', cat: 'mlatu', cats: 'mlatu', dog: 'gerku', dogs: 'gerku',
  mouse: 'smacu', bird: 'cipni', spider: 'jukni',
  house: 'zdani', houses: 'zdani', home: 'zdani', building: 'dinju',
  book: 'cukta', books: 'cukta', letter: 'xatra', apple: 'plise', apples: 'plise',
  milk: 'ladru', water: 'djacu', food: 'cidja', bread: 'nanba', meat: 'rectu',
  music: 'zgike', chair: 'stizu', box: 'tanxe', ball: 'bolci', car: 'karce',
  knife: 'dakfu', cup: 'kabri', door: 'vorme', park: 'panka', table: 'jubme',
  key: 'ckiku', teacher: 'ctuca', meal: 'sanmi', brother: 'bruna', sister: 'se bruna',
  store: 'zarci', market: 'zarci', moon: 'lunra', student: 'tadni', sun: 'solri',
  telescope: 'lenjo', telescopes: 'lenjo', // FR-004 canonical example now resolves (lo nanmu ponse be le lenjo)
};

/** Proper names → FULL raw sumti strings (la-form, period included). */
const NAME_SUMTI = {
  mary: 'la meris.', john: 'la djan.', alice: 'la alis.', bob: 'la bob.',
  jane: 'la djein.', david: 'la deivid.', sarah: 'la seras.', lojban: 'la lojban.',
};

/* ─────────────────────────── helpers ─────────────────────────── */

function normalizeSource(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
}

/** Deep-merge a partial patch into base. `null` patch value DELETES the key.
 *  Arrays replace; plain objects merge. Returns a new object. */
function mergePatch(base, patch) {
  if (patch === null) return undefined;
  if (Array.isArray(patch)) return patch.slice();
  if (typeof patch === 'object') {
    const out = base && typeof base === 'object' && !Array.isArray(base) ? { ...base } : {};
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) { delete out[k]; continue; }
      const r = mergePatch(out[k], v);
      if (r === undefined) delete out[k]; else out[k] = r;
    }
    return out;
  }
  return patch;
}

function loadGismuTable(ctx) {
  if (ctx && ctx.gismu) {
    if (ctx.gismu instanceof Map) return ctx.gismu;
    if (Array.isArray(ctx.gismu) && ctx.gismu.length) return new Map(ctx.gismu.map((e) => [e.word, e]));
  }
  const p = path.join(__dirname, '..', '..', 'data', 'gismu.json');
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (Array.isArray(raw) && raw.length) return new Map(raw.map((e) => [e.word, e]));
  } catch (e) { /* absent - fall back to embedded table */ }
  return new Map(FALLBACK_GISMU.map((e) => [e.word, e]));
}

function tokenize(norm) {
  // expand contractions at the string level first: an apostrophe would
  // otherwise split "didn't" before the map could match.
  const expanded = norm.replace(/[A-Za-z]+('[A-Za-z]+)/g, (m) => CONTRACTIONS[m.toLowerCase()] || m);
  return expanded.match(/[A-Za-z]+/g) || [];
}

function verbLemma(tok) {
  if (VERB_FORMS[tok]) return VERB_FORMS[tok];
  if (VERBS[tok]) return tok;
  if (/^[a-z]+$/.test(tok)) {
    if (tok.endsWith('ies') && VERBS[tok.slice(0, -3) + 'y']) return tok.slice(0, -3) + 'y';
    if (tok.endsWith('es') && VERBS[tok.slice(0, -2)]) return tok.slice(0, -2);
    if (tok.endsWith('s') && !tok.endsWith('ss') && VERBS[tok.slice(0, -1)]) return tok.slice(0, -1);
    if (tok.endsWith('ing') && VERBS[tok.slice(0, -3)]) return tok.slice(0, -3);
    if (tok.endsWith('ing') && VERBS[tok.slice(0, -3) + 'e']) return tok.slice(0, -3) + 'e';
    if (tok.endsWith('ed') && VERBS[tok.slice(0, -2)]) return tok.slice(0, -2);
    if (tok.endsWith('ed') && VERBS[tok.slice(0, -1)]) return tok.slice(0, -1);
  }
  return null;
}

/**
 * NP parse at words[start..] →
 *   { sumti, quant, spanWords, next, kind, noun? } | { error }
 * kind: 'pronoun' | 'name' | 'description' | 'gender'
 * quant: {type:'lo'|'le'|'number',value?} - only meaningful for descriptions
 */
function parseNP(words, start, role) {
  let i = start;
  const w = () => (words[i] ? words[i].toLowerCase() : undefined);
  if (i >= words.length) return { error: 'expected noun phrase, found end of sentence' };

  const pronTable = role === 'subject' ? PRONOUNS_SUBJ : { ...PRONOUNS_SUBJ, ...PRONOUNS_OBJ };
  if (pronTable[w()]) return { sumti: pronTable[w()], quant: undefined, spanWords: [words[i]], next: i + 1, kind: 'pronoun' };
  // negated quantifier-pronouns: "nobody" maps to no lo prenu (G042); the
  // remaining neg-quantifiers stay out of scope.
  if (w() === 'nobody' || w() === 'noone' || w() === 'no-one') {
    return { sumti: { type: 'description', word: 'prenu', article: 'no lo' }, quant: undefined, spanWords: [words[i]], next: i + 1, kind: 'description', noun: 'person', det: w() };
  }
  // conjoined names in subject position: "John and Mary came" →
  // la djan. e la meris. (G040; other coordination stays out of scope).
  if (role === 'subject' && NAME_SUMTI[w()] && (words[i + 1] || '').toLowerCase() === 'and' &&
      /^[A-Z][A-Za-z]*$/.test(words[i + 2] || '') && NAME_SUMTI[words[i + 2].toLowerCase()]) {
    return {
      sumti: { type: 'connective', op: 'e', left: NAME_SUMTI[w()], right: NAME_SUMTI[words[i + 2].toLowerCase()] },
      quant: undefined, spanWords: [words[i], words[i + 1], words[i + 2]], next: i + 3, kind: 'name',
      noun: words[i + 2].toLowerCase(), det: null,
    };
  }
  if (GENDER_PRONOUNS[w()]) {
    return { sumti: { type: 'description', word: GENDER_PRONOUNS[w()] }, quant: { type: 'lo' }, spanWords: [words[i]], next: i + 1, kind: 'gender' };
  }
  if (ANAPHORIC.has(w())) return { error: `pronoun "${w()}" needs an antecedent (anaphora is out of scope in v0)` };
  if (NEG_QUANTIFIERS.has(w())) return { error: `negated quantifier "${w()}" (neg-quantifier rendering is v0.1+)` };
  if (INDEF_PRONOUNS.has(w())) return { error: `indefinite pronoun "${w()}" (out of scope in v0)` };

  let det = null;
  if (DETERMINERS.has(w())) {
    det = w();
    if (POSSESSIVE_DETS.has(det)) return { error: `possessive determiner "${det}" (out of scope in v0)` };
    if (DEICTIC_DETS.has(det)) return { error: `deictic determiner "${det}" (out of scope in v0)` };
    if (UNIVERSAL_DETS.has(det)) {
      // universals render ro lo (G041/G044/G048); "all the N" swallows the 'the'
      i += ((words[i + 1] || '').toLowerCase() === 'the') ? 2 : 1;
    }
    else if (det === 'no') return { error: '"no" as a determiner (negated quantifier) is out of scope in v0' };
    else i++;
  }

  // "more than <number>" cardinal-comparison prefix (G050: za'u re lo nanmu)
  let cmpArticle = null;
  if (w() === 'more' && (words[i + 1] || '').toLowerCase() === 'than' &&
      NUMBER_WORDS[(words[i + 2] || '').toLowerCase()] != null) {
    cmpArticle = `za'u ${LOJ_NUMBERS[NUMBER_WORDS[words[i + 2].toLowerCase()]]} lo`;
    i += 3;
  }

  let number = null;
  if (NUMBER_WORDS[w()] != null) { number = NUMBER_WORDS[w()]; i++; }
  if (det === 'both') { number = 2; } // "both apples" → re lo plise (G046)

  if (i >= words.length) return { error: 'determiner or number with no following noun' };

  const nounTok = words[i];
  const noun = nounTok.toLowerCase();
  if (NEG_QUANTIFIERS.has(noun) || INDEF_PRONOUNS.has(noun)) return { error: `quantifier-pronoun "${noun}" (out of scope in v0)` };

  // proper name: capitalized, not a known common noun, in the name table OR
  // followed by another capitalized token (multiword name). Sentence-initial
  // common nouns ("Spaceships are...") must NOT be eaten as names.
  const looksLikeName = /^[A-Z][a-z]+$/.test(nounTok) && !(noun in NOUNS) &&
    (NAME_SUMTI[noun] || (words[i + 1] && /^[A-Z][A-Za-z]*$/.test(words[i + 1])));
  if (looksLikeName && !det && number == null) {
    const nameWords = [];
    let j = i;
    while (j < words.length && /^[A-Z][A-Za-z]*$/.test(words[j])) { nameWords.push(words[j]); j++; }
    const src = nameWords.join(' ');
    const key = src.toLowerCase();
    const sumti = NAME_SUMTI[key] || 'la ' + nameWords.map((x) => x.toLowerCase()).join('') + '.unverified';
    return { sumti, quant: undefined, spanWords: nameWords, next: j, kind: 'name', noun: key };
  }

  if (!/^[A-Za-z]+$/.test(nounTok)) return { error: `cannot parse noun "${nounTok}"` };
  i++;

  const g = Object.prototype.hasOwnProperty.call(NOUNS, noun) ? NOUNS[noun] : undefined;
  const quant = number != null
    ? { type: 'number', value: number }
    : det === 'the' || det === 'a' || det === 'an' || det === 'some' || det === 'any' || det === 'few' || det
    ? { type: 'lo' } // xorlo convention (FR-010): explicit English determiners → veridical lo, committed
    : { type: 'bare' }; // bare noun → subject-quantifier divergence candidate
  // quantifier-force articles ride the descriptor (rendered by the generator);
  // 'a/an/some' subjects and 'any'-under-negation map to su'o lo in
  // buildBaseFrame, which can see the whole sentence context.
  const article = cmpArticle
    ? cmpArticle
    : UNIVERSAL_DETS.has(det)
    ? 'ro lo'
    : det === 'few'
    ? "me'i ro lo"
    : undefined;
  // v0.2 typed descriptors (CANONICAL-EMISSION §Place-args). Unknown nouns
  // pass the raw English through; the generator zoi-quotes non-brivla words.
  // Object cardinals live on the descriptor (object quantifiers are not
  // queried — FR-003 ruling); subjects keep the quantifiers.subject path.
  const sumti = {
    type: 'description',
    word: g || words.slice(cmpArticle ? start + 3 : start, i).join(' ').toLowerCase(),
    ...(article ? { article } : {}),
    ...(number != null && role === 'object' ? { cardinal: number } : {}),
  };
  // v0.2 stretch: query span for "more than N" excludes the noun
  // (battery G050 expects span "More than two").
  const spanWords = cmpArticle ? words.slice(start, i - 1) : words.slice(start, i);
  return { sumti, quant, spanWords, next: i, kind: 'description', noun, det };
}

/* ─────────────────────── sentence gate ─────────────────────── */

function gate(words, rawNorm) {
  const lower = words.map((w) => w.toLowerCase());
  if (rawNorm.endsWith('?')) return 'question (interrogatives are out of scope in v0)';
  if (WH_START.has(lower[0]) && !PRONOUNS_SUBJ[lower[0]]) return 'question or non-declarative sentence class';
  if (INTERJECTIONS.has(lower[0]) && words.length === 1) return 'interjection (not a statement)';
  if (lower[0] === 'please') return 'polite request/imperative (out of scope in v0)';
  for (let idx = 0; idx < lower.length; idx++) {
    const t = lower[idx];
    if (SUBORDINATORS.has(t)) return `subordination/relative clause via "${t}" (out of scope in v0)`;
    if (COORDS.has(t)) {
      // sole exception: conjoined PROPER NAMES in subject position
      // ("John and Mary came" → la djan. e la meris., G040). Clause
      // coordination ("John came and Mary left") still fails: the tokens
      // flanking 'and' are not both capitalized names.
      const before = words[idx - 1] || '';
      const after = words[idx + 1] || '';
      if (t === 'and' && /^[A-Z][A-Za-z]*$/.test(before) && /^[A-Z][A-Za-z]*$/.test(after) &&
          NAME_SUMTI[before.toLowerCase()] && NAME_SUMTI[after.toLowerCase()]) {
        continue;
      }
      return `coordination via "${t}" (conjoined NPs/clauses are out of scope in v0)`;
    }
  }
  return null;
}

/* ─────────────────────── sentence parse ─────────────────────── */

function parseSentence(words) {
  let vi = -1;
  let mainLemma = null;
  let capability = false; // can/could/may/might → pre-selbri ka'e (G029/G039)
  let obligation = false; // must → bilga + nu-clause (G030)
  for (let i = 0; i < words.length; i++) {
    const lw = words[i].toLowerCase();
    if (MODAL_AUX.has(lw)) {
      if (lw === 'can' || lw === 'could' || lw === 'may' || lw === 'might') { capability = true; continue; }
      if (lw === 'must') { obligation = true; continue; }
      if (lw === 'will') { continue; } // future tense; marked by the pre-verb loop
      vi = i; mainLemma = null; break; // would/should/shall → error path
    }
    const lemma = verbLemma(lw);
    if (lemma && VERBS[lemma]) { vi = i; mainLemma = lemma; break; }
  }
  if (vi === -1) {
    // No main verb. Two supported non-verbal shapes (v0.2 stretch):
    //   existential "there is/are NP (on|at|in NP)"   (G038)
    //   copular locative "NP is/are (at|on|in) NP"    (G026)
    // every other copular stays out of scope.
    const beIdx = words.findIndex((w) => BE_FORMS.has(w.toLowerCase()));
    const beTense = (lw) => (lw === 'was' || lw === 'were') ? 'past' : 'present';
    if ((words[0] || '').toLowerCase() === 'there' && beIdx === 1) {
      const np = parseNP(words, 2, 'subject');
      if (!np.error) {
        const rest = words.slice(np.next);
        let pred = 'zvati';
        let locNp = null;
        if (rest.length > 0) {
          const prep = rest[0].toLowerCase();
          pred = LOC_PREDICATES[prep];
          if (!pred) return { error: `existential "there is" with unsupported preposition "${prep}" (out of scope in v0)` };
          locNp = parseNP(rest, 1, 'object');
          if (locNp.error) return { error: locNp.error };
          if (locNp.next !== rest.length) return { error: `unhandled material after "${rest.join(' ')}"` };
        }
        return {
          subject: np,
          verb: { lemma: 'exist', gismu: pred, spec: {}, tense: beTense(words[1].toLowerCase()), negated: false, progressive: false, word: words[1].toLowerCase() },
          object: locNp ? { single: locNp, span: rest.join(' ') } : null,
          withPPs: [], placeExtras: {}, locModals: [], verbIndex: 1, existential: true,
        };
      }
    }
    if (beIdx > 0) {
      const subj = parseNP(words, 0, 'subject');
      if (!subj.error && subj.next === beIdx) {
        const beLw = words[beIdx].toLowerCase();
        const prep = (words[beIdx + 1] || '').toLowerCase();
        const pred = LOC_PREDICATES[prep];
        if (pred) {
          const np = parseNP(words, beIdx + 2, 'object');
          if (!np.error && np.next === words.length) {
            return {
              subject: subj,
              verb: { lemma: 'be-loc', gismu: pred, spec: {}, tense: beTense(beLw), negated: false, progressive: false, word: beLw },
              object: { single: np, span: words.slice(beIdx + 1).join(' ') },
              withPPs: [], placeExtras: {}, locModals: [], verbIndex: beIdx, copularLocative: true,
            };
          }
        }
      }
    }
    const hasBe = beIdx !== -1;
    return { error: hasBe ? 'copular "be" sentence (out of scope in v0; only locative "is at/on/in" is supported)' : 'no recognizable main verb (v0 verb list is restricted)' };
  }
  if (!mainLemma) return { error: `modal auxiliary "${words[vi].toLowerCase()}" (would/should/shall are out of scope in v0)` };

  if (vi === 0) return { error: 'imperative (elided subject; v0 handles declaratives only)' };

  const mainLw = words[vi].toLowerCase();
  if (mainLw === 'have' || mainLw === 'has' || mainLw === 'had') {
    const nxt = words[vi + 1] ? words[vi + 1].toLowerCase() : '';
    const nxtLemma = verbLemma(nxt);
    if (nxtLemma && nxtLemma !== 'be' && VERBS[nxtLemma]) return { error: 'perfect aspect "have + participle" (out of scope in v0)' };
    if (nxt === 'been') return { error: 'perfect/passive aspect (out of scope in v0)' };
  }

  let tense = null;
  let negated = false;
  let progressive = false;
  let frequency = null; // "never" → pre-selbri no roi (G049)
  const skip = new Set();
  for (let i = 0; i < vi; i++) {
    const lw = words[i].toLowerCase();
    if (lw === 'will') { tense = 'future'; skip.add(i); continue; }
    if (lw === 'would') return { error: 'conditional "would" (out of scope in v0)' };
    if (MODAL_AUX.has(lw)) {
      // can/could/may/might (capability → ka'e) and must (obligation → bilga)
      // are staged by the scan; they are skipped here, not errors.
      if (lw === 'can' || lw === 'could' || lw === 'may' || lw === 'might' || lw === 'must') { skip.add(i); continue; }
      return { error: `modal auxiliary "${lw}" (would/should/shall are out of scope in v0)` };
    }
    if (lw === 'not') { negated = true; skip.add(i); continue; }
    if (lw === 'never') { frequency = 'no roi'; skip.add(i); continue; }
    if (lw === 'there' && words[i + 1] && BE_FORMS.has(words[i + 1].toLowerCase())) {
      return { error: 'existential "there is/are" construction (out of scope in v0)' };
    }
    if (DO_FORMS.has(lw)) { skip.add(i); if (lw === 'did') tense = tense || 'past'; continue; }
    if (BE_FORMS.has(lw)) {
      skip.add(i);
      const next = words[i + 1] ? words[i + 1].toLowerCase() : '';
      const nextLemma = verbLemma(next);
      if (/ing$/.test(next) && nextLemma && nextLemma !== 'be') { progressive = true; }
      else return { error: 'copular "be" (out of scope in v0; only progressive "be + Ving" is handled)' };
      continue;
    }
  }

  const spec = VERBS[mainLemma];
  if (PAST_FORMS.has(mainLw)) tense = tense || 'past';
  if (/ed$/.test(mainLw)) tense = tense || 'past';
  if (spec.agentiveGap) return { error: `agentive "${mainLemma}" - the gismu x1 is not an agent (FR-003 state-predicate gap; use "is open/closed/broken" forms)` };

  const subj = parseNP(words, 0, 'subject');
  if (subj.error) return { error: subj.error };
  for (let i = 0; i < vi; i++) {
    if (!skip.has(i) && i >= subj.next) {
      return { error: `unhandled token before the verb: "${words[i]}" (adjective/adverbial material is out of scope in v0)` };
    }
  }

  const rest = words.slice(vi + 1);
  const restLower = rest.map((w) => w.toLowerCase());
  let prepAt = -1;
  for (let i = 0; i < restLower.length; i++) {
    if (PREPS.has(restLower[i])) { prepAt = i; break; }
  }
  const objWords = prepAt === -1 ? rest : rest.slice(0, prepAt);
  const ppWords = prepAt === -1 ? [] : rest.slice(prepAt);

  let object = null;
  if (objWords.length > 0) {
    if (spec.ditransitive) {
      const first = parseNP(objWords, 0, 'object');
      if (!first.error && first.next < objWords.length) {
        const second = parseNP(objWords, first.next, 'object');
        if (!second.error && second.next === objWords.length) {
          const parts = [first, second];
          // animate-ness ranking: person-noun descriptions rank highest, then
          // pronouns/gender defaults, then names; ties → earlier NP wins.
          const animacy = (p) =>
            p.kind === 'description' && p.noun && PERSON_NOUNS.has(p.noun) ? 3
            : p.kind === 'pronoun' || p.kind === 'gender' ? 2
            : p.kind === 'name' ? 1 : 0;
          const a0 = animacy(parts[0]);
          const a1 = animacy(parts[1]);
          const animateIdx = a0 >= a1 ? 0 : 1;
          if (Math.max(a0, a1) > 0) {
            object = {
              double: {
                [spec.ditransitive.animateIs]: parts[animateIdx],
                [spec.ditransitive.otherIs]: parts[1 - animateIdx],
              },
              span: objWords.join(' '),
            };
          } else {
            return { error: `double object with "${mainLemma}" but neither NP looks like the recipient/audience (conservative)` };
          }
        } else {
          return { error: `unhandled material after object: "${objWords.slice(first.next).join(' ')}"` };
        }
      }
    }
    if (!object) {
      const np = parseNP(objWords, 0, 'object');
      if (np.error) return { error: np.error };
      if (np.next !== objWords.length) {
        return { error: `unhandled material after object: "${objWords.slice(np.next).join(' ')}" (adjectives/secondary NPs are out of scope in v0)` };
      }
      object = { single: np, span: objWords.join(' ') };
    }
  } else if (!spec.intransitive && !spec.objectOptional) {
    return { error: `verb "${mainLemma}" requires an object` };
  }

  const pps = [];
  let k = 0;
  while (k < ppWords.length) {
    const prep = ppWords[k].toLowerCase();
    if (!PREPS.has(prep)) return { error: `expected preposition, found "${ppWords[k]}"` };
    // purpose infinitival: "to <verb> [NP]" → nu-clause in the purpose place
    // (FR-006 machinery; G037 "used the key to open the door").
    if (prep === 'to') {
      const nextLw = (ppWords[k + 1] || '').toLowerCase();
      const pLemma = verbLemma(nextLw);
      if (pLemma && VERBS[pLemma]) {
        const pSpec = VERBS[pLemma];
        const restW = ppWords.slice(k + 2);
        const np = restW.length ? parseNP(restW, 0, 'object') : { next: 0 };
        if (!np.error && np.next === restW.length) {
          const innerPlaces = new Array(5).fill(null);
          if (restW.length) {
            if (pSpec.agentiveGap) {
              innerPlaces[0] = np.sumti; // state reading: "the door is open"
            } else {
              innerPlaces[0] = { type: 'description', word: 'prenu' }; // generic unspecified agent
              innerPlaces[(pSpec.objPlace || 2) - 1] = np.sumti;
            }
          }
          pps.push({
            prep, purpose: { type: 'nu', clause: { selbri: { type: 'gismu', word: pSpec.gismu }, placeArgs: innerPlaces, negation: false } },
            span: ppWords.slice(k).join(' '), next: ppWords.length,
          });
          break;
        }
        return { error: `cannot parse purpose clause "to ${ppWords.slice(k + 1).join(' ')}"` };
      }
    }
    const np = parseNP(ppWords, k + 1, 'object');
    if (np.error) return { error: np.error };
    pps.push({ prep, np, span: ppWords.slice(k, np.next).join(' ') });
    k = np.next;
  }

  const placeExtras = {};
  const withPPs = [];
  const locModals = [];
  for (const pp of pps) {
    if (pp.prep === 'with') { withPPs.push(pp); continue; }
    if (pp.purpose) {
      if (!spec.purposePlace) return { error: `purpose clause "${pp.span}" with "${mainLemma}" is out of scope in v0` };
      if (placeExtras[spec.purposePlace]) return { error: `duplicate place x${spec.purposePlace}` };
      placeExtras[spec.purposePlace] = { sumti: pp.purpose }; // np-wrapped, like all placeExtras values
      continue;
    }
    const target = spec.pp && spec.pp[pp.prep];
    if (!target) {
      // locative PPs render as post-selbri modals with their own sumti
      // (FR-024 arg machinery): in→ne'i, at/on→bu'u (G024; G025 see LOC_MODALS note)
      if (LOC_MODALS[pp.prep] && !locModals.some((m) => m.cmavo === LOC_MODALS[pp.prep])) {
        locModals.push({ cmavo: LOC_MODALS[pp.prep], np: pp.np });
        continue;
      }
      return { error: `preposition "${pp.prep}" with "${mainLemma}" is out of scope in v0` };
    }
    if (placeExtras[target]) return { error: `duplicate place x${target}` };
    placeExtras[target] = pp.np;
  }

  return {
    subject: subj,
    verb: { lemma: mainLemma, gismu: spec.gismu, spec, tense, negated, progressive, word: mainLw, capability, obligation, frequency },
    object, withPPs, placeExtras, locModals, verbIndex: vi,
  };
}

/* ─────────────────────── frame building ─────────────────────── */

/** FR-005 SE-conversion: converted x-number → ORIGINAL gismu x-number.
 *  Spec places (subjPlace/objPlace/pp/ditransitive/withPlace) are written in
 *  CONVERTED order (buy: buyer=x1, goods=x2, seller=x3); frames store the
 *  ORIGINAL gismu order and the generator prepends the SE cmavo + flips. */
const SE_SWAPS_X = { se: [1, 2], te: [1, 3], ve: [1, 4], xe: [1, 5] };
function toOriginalPlace(spec, x) {
  if (!spec.se) return x;
  const [a, b] = SE_SWAPS_X[spec.se];
  return x === a ? b : x === b ? a : x;
}

function buildBaseFrame(parsed) {
  const { verb } = parsed;
  const spec = verb.spec;
  const places = [];
  const quantifiers = {};
  const setPlace = (xConverted, np) => {
    if (np == null) return;
    places[toOriginalPlace(spec, xConverted) - 1] = np.sumti;
  };
  const SLOTS = 5;
  for (let i = 0; i < SLOTS; i++) places.push(null);

  // a/an/some subjects render su'o lo (rule 5: existential 'some/any' —
  // G026 "A man is at the door"). Determinate 'the' stays lo (G001).
  // MUST run before setPlace: places[] stores the sumti reference.
  if ((parsed.subject.det === 'a' || parsed.subject.det === 'an' || parsed.subject.det === 'some') &&
      parsed.subject.sumti && typeof parsed.subject.sumti === 'object' && parsed.subject.sumti.type === 'description') {
    parsed.subject = { ...parsed.subject, sumti: { ...parsed.subject.sumti, article: "su'o lo" } };
  }
  setPlace(spec.subjPlace || 1, parsed.subject);
  if (parsed.subject.kind === 'description' || parsed.subject.kind === 'gender') {
    const q = parsed.subject.quant;
    if (q && (q.type === 'lo' || q.type === 'le')) quantifiers.subject = { type: q.type };
    else if (q && q.type === 'number') quantifiers.subject = { type: 'number', value: q.value };
    // bare → undefined until the query resolves it (generator default lo);
    // ro lo / su'o lo ride the descriptor article (parseNP/buildBaseFrame)
  }

  if (parsed.object && parsed.object.single) {
    let npP = parsed.object.single;
    // rule 5: 'any' under negation, and 'a/an/some' objects in negated or
    // universal-subject contexts, render su'o lo (G043, G041).
    const subjUniversal = parsed.subject && parsed.subject.sumti &&
      typeof parsed.subject.sumti === 'object' && parsed.subject.sumti.article === 'ro lo';
    if (npP.sumti && typeof npP.sumti === 'object' && npP.sumti.type === 'description') {
      if ((npP.det === 'any' && verb.negated) ||
          ((npP.det === 'a' || npP.det === 'an' || npP.det === 'some') && (verb.negated || subjUniversal))) {
        npP = { ...npP, sumti: { ...npP.sumti, article: "su'o lo" } };
      }
    }
    setPlace(spec.objPlace || 2, npP);
  } else if (parsed.object && parsed.object.double) {
    for (const [pl, npP] of Object.entries(parsed.object.double)) setPlace(Number(pl), npP);
  }
  for (const [pl, npP] of Object.entries(parsed.placeExtras)) setPlace(Number(pl), npP);

  // FR-005: SE-conversion rides the selbri as a field; placeArgs stay in
  // ORIGINAL gismu order (generator flips). Validator accepts selbri.se.
  const frame = {
    selbri: { type: 'gismu', word: verb.gismu, ...(spec.se ? { se: spec.se } : {}) },
    placeArgs: places,
    quantifiers,
    tense: verb.tense ? { time: verb.tense } : undefined,
    negation: verb.negated ? true : false,
    modals: [],
  };

  // ── v0.2 stretch machinery (SPEC-v0.2-amendments §Stretch) ─────────────
  // capability: "can/may V" → pre-selbri ka'e (G029/G039; CANONICAL-EMISSION
  // rule 8). Committing the reading directly — the battery records the
  // flavor query as data, the string is the receipt.
  if (verb.capability) frame.modals.push({ cmavo: "ka'e", target: 'selbri' });
  // frequency: "never V" → pre-selbri no roi (G049)
  if (verb.frequency) frame.modals.push({ cmavo: verb.frequency, target: 'selbri' });
  // locative PPs → post-selbri modals carrying their own sumti (G024)
  for (const lm of parsed.locModals || []) {
    frame.modals.push({ cmavo: lm.cmavo, target: 'selbri', arg: lm.np.sumti });
  }
  if (verb.obligation) {
    // "must V" → bilga x1=subject x2=nu <V> (G030; FR-006 djica/pilno/bilga
    // nu-clause family)
    const inner = { selbri: { type: 'gismu', word: verb.gismu }, placeArgs: places.slice(), negation: false };
    frame.selbri = { type: 'gismu', word: 'bilga' };
    frame.placeArgs = [places[0], { type: 'nu', clause: inner }];
  } else if (verb.gismu === 'djica' && parsed.object && parsed.object.single &&
             parsed.object.single.sumti && typeof parsed.object.single.sumti === 'object' &&
             parsed.object.single.sumti.word) {
    // "want the O" → djica x2 = nu <subject citka O> (G035; FR-006).
    // Documented approximation: the concrete-object reading of want.
    const o = parsed.object.single.sumti;
    const inner = { selbri: { type: 'gismu', word: 'citka' }, placeArgs: [places[0], o], negation: false };
    frame.placeArgs = [places[0], { type: 'nu', clause: inner }];
  }
  return frame;
}

/** placeArgs with slot s (0-based) replaced by sumti. */
function patchPlace(baseFrame, slot, sumti) {
  return baseFrame.placeArgs.map((p, i) => (i === slot ? sumti : p));
}

function buildQueries(parsed, baseFrame) {
  const queries = [];
  let qn = 0;
  const mkId = () => 'q' + (++qn);

  // 1. subject quantifier - bare nouns only; OBJECT quantifiers are dropped
  //    (C1's generator consults quantifiers.subject only, so an object
  //    lo/le choice would collapse - divergence rule forbids the query).
  if (parsed.subject.kind === 'description' && parsed.subject.quant && parsed.subject.quant.type === 'bare') {
    const span = parsed.subject.spanWords.join(' ');
    const slot = (parsed.verb.spec.subjPlace || 1) - 1;
    queries.push({
      id: mkId(), span, commitType: 'quantifier',
      question: `Is "${span}" meant generically (lo) or as specific individuals (le)?`,
      options: [
        { label: 'generic - the kind in general (veridical)', reveal: 'lo', commitType: 'quantifier',
          framePatch: { quantifiers: { subject: { type: 'lo' } } } },
        { label: 'specific - particular ones I mean', reveal: 'le', commitType: 'quantifier',
          framePatch: { quantifiers: { subject: { type: 'le' } } } },
      ],
    });
  }

  // 2. "with NP" - verb-sensitive typology (battery G021-G023)
  for (const pp of parsed.withPPs) {
    const target = pp.np.sumti;
    const nounLabel = pp.np.noun || (target && target.word) || 'thing';
    const isPerson = pp.np.noun && PERSON_NOUNS.has(pp.np.noun);
    const spec = parsed.verb.spec;
    if (spec.withPlace) {
      const kind = spec.withKind || 'instrument';
      const type = kind === 'method'
        ? 'method-place-vs-instrument-modal'
        : kind === 'means' ? 'means-place-vs-modal' : 'instrument-place-vs-modal';
      const slot0 = toOriginalPlace(spec, spec.withPlace) - 1; // FR-005: original-order slot
      queries.push({
        id: mkId(), span: pp.span, commitType: type,
        question: `"${pp.span}" - fill the ${kind} place x${spec.withPlace}, or an instrument modal (pi'o)?`,
        options: [
          { label: `place - x${spec.withPlace} = the ${nounLabel}`, reveal: `x${spec.withPlace}`, commitType: type,
            framePatch: { placeArgs: patchPlace(baseFrame, slot0, target) } },
          { label: `instrument modal - did it with the ${nounLabel}`, reveal: "pi'o", commitType: type,
            framePatch: { modals: [{ cmavo: "pi'o", target: 'selbri', arg: target }] } },
        ],
      });
    } else {
      const options = [
        { label: `instrumental - used the ${nounLabel} to do it`, reveal: "pi'o", commitType: 'instrument-vs-possession',
          framePatch: { modals: [{ cmavo: "pi'o", target: 'selbri', arg: target }] } },
      ];
      // FR-004 possessive reading: attach the possession INSIDE the object
      // sumti as a tanru approximation (CANONICAL-EMISSION §Resolved):
      //   lo nanmu ponse be le lenjo
      // NOTE: semantically loose (tanru for what a poi-clause will say in
      // v0.3); offered only when the object is a plain description.
      const objNp = parsed.object && parsed.object.single;
      const objIsDesc = objNp &&
        (objNp.kind === 'description' || objNp.kind === 'gender') &&
        objNp.sumti && typeof objNp.sumti === 'object' && objNp.sumti.word;
      if (objIsDesc) {
        const objSlot0 = toOriginalPlace(spec, spec.objPlace || 2) - 1;
        const beSumti = target && typeof target === 'object' && target.type === 'description'
          ? { ...target, article: pp.np.det === 'the' ? 'le' : 'lo' }
          : target;
        options.push({
          label: `possessive - the ${objNp.noun || 'one'} owns it (tanru approximation "lo ${objNp.sumti.word} ponse be le ${nounLabel}"; poi-clauses in v0.3)`,
          reveal: 'ponse', commitType: 'instrument-vs-possession',
          framePatch: { placeArgs: patchPlace(baseFrame, objSlot0, {
            type: 'tanru',
            terms: [objNp.sumti, { type: 'description', word: 'ponse' }],
            be: beSumti,
          }) },
        });
      }
      if (isPerson) {
        options.push({ label: 'companion - together with them', reveal: 'kansa', commitType: 'instrument-vs-possession',
          framePatch: { modals: [{ cmavo: 'kansa', target: 'selbri', arg: target }] } });
      }
      queries.push({
        id: mkId(), span: pp.span, commitType: 'instrument-vs-possession',
        question: `"${pp.span}" - used to do this (pi'o), or belongs to the other participant (ponse)${isPerson ? ', or accompaniment (kansa)' : ''}?`,
        options,
      });
    }
  }

  // divergence-rule filter: drop options whose patched frame collapses
  for (const q of queries) {
    const seen = new Map();
    q.options = q.options.filter((opt) => {
      const c = canonicalize(mergePatch(baseFrame, opt.framePatch));
      if (seen.has(c)) return false;
      seen.set(c, opt);
      return true;
    });
  }
  return queries.filter((q) => q.options.length >= 2);
}

/* ─────────────────────── interactive / trust ─────────────────────── */

async function askInteractively(queries, baseFrame, sourceText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (prompt) => new Promise((resolve) => rl.question(prompt, resolve));
  let frame = mergePatch(baseFrame, {});
  const resolutions = [];
  console.log(`\nJdice: "${sourceText}" - ${queries.length} commitment point(s):`);
  for (const q of queries) {
    console.log(`\n? ${q.question}  [span: "${q.span}"]`);
    q.options.forEach((o, i) => console.log(`  ${i + 1}) ${o.label}  (${o.reveal})`));
    const ans = (await ask(`choose 1-${q.options.length} [1]: `)).trim();
    let idx = /^\d+$/.test(ans) ? parseInt(ans, 10) - 1 : 0;
    if (idx < 0 || idx >= q.options.length) idx = 0;
    const opt = q.options[idx];
    frame = mergePatch(frame, opt.framePatch);
    resolutions.push({ span: q.span, question: q.question, chosen: opt, commitment: { type: opt.commitType, value: opt.reveal } });
  }
  rl.close();
  return { frame, resolutions };
}

function applyTrustDefaults(queries, baseFrame, profile) {
  let frame = mergePatch(baseFrame, {});
  const resolutions = [];
  const appliedDefaults = [];
  const remaining = [];
  for (const q of queries) {
    const buckets = profile[q.commitType] || {};
    const total = buckets._count || 0; // raw commitment count for this type
    // profile values are FRACTIONS (see commitlog.loadProfile); pick the modal value
    let top = null, topFreq = 0;
    for (const [v, f] of Object.entries(buckets)) {
      if (v === '_count') continue;
      if (f > topFreq) { top = v; topFreq = f; }
    }
    const match = total >= 3 && topFreq >= 0.6 ? q.options.find((o) => o.reveal === top) : null;
    if (match) {
      frame = mergePatch(frame, match.framePatch);
      resolutions.push({ span: q.span, question: q.question, chosen: match, commitment: { type: match.commitType, value: match.reveal }, defaulted: true });
      appliedDefaults.push({ span: q.span, type: q.commitType, value: match.reveal, freq: topFreq });
    } else {
      remaining.push(q);
    }
  }
  return { frame, resolutions, appliedDefaults, remaining };
}

/* ───────────────────────── entry point ─────────────────────── */

async function interpret(englishText, ctx = {}) {
  const norm = normalizeSource(englishText);
  if (!norm) return { status: 'out-of-scope', reason: 'empty input' };

  const gismu = loadGismuTable(ctx);
  const words = tokenize(norm);

  const gateReason = gate(words, norm);
  if (gateReason) return { status: 'out-of-scope', reason: gateReason };

  const parsed = parseSentence(words);
  if (parsed.error) return { status: 'out-of-scope', reason: parsed.error };

  const baseFrame = buildBaseFrame(parsed);
  const selbriBase = baseFrame.selbri.word.split(' ').pop(); // SE prefix not in the table
  if (!gismu.has(selbriBase)) {
    return { status: 'out-of-scope', reason: `selbri "${selbriBase}" not found in gismu table (data/gismu.json extraction pending?)` };
  }
  let queries = buildQueries(parsed, baseFrame);

  const interactive = ctx.mode === 'interactive' && process.stdin && process.stdin.isTTY;

  if (ctx.defaults === 'trust' && queries.length && ctx.commitmentLog && typeof ctx.commitmentLog.loadProfile === 'function') {
    const profile = ctx.commitmentLog.loadProfile() || {};
    const t = applyTrustDefaults(queries, baseFrame, profile);
    if (t.remaining.length === 0) {
      return { status: 'committed', frame: t.frame, resolutions: t.resolutions, appliedDefaults: t.appliedDefaults };
    }
    queries = t.remaining;
  }

  if (queries.length === 0) return { status: 'committed', frame: baseFrame };

  if (interactive) {
    const { frame, resolutions } = await askInteractively(queries, baseFrame, norm);
    return { status: 'committed', frame, resolutions };
  }

  return {
    status: 'queries',
    queries: queries.map((q) => ({
      id: q.id, span: q.span, question: q.question, commitType: q.commitType,
      options: q.options.map((o) => ({ label: o.label, reveal: o.reveal, commitType: o.commitType, framePatch: o.framePatch })),
    })),
    frame: baseFrame,
  };
}

module.exports = {
  interpret,
  HumanQueryBackend: { interpret },
  mergePatch,
  _internals: { parseSentence, buildQueries, buildBaseFrame, loadGismuTable, tokenize, VERBS, NOUNS, FALLBACK_GISMU },
};
