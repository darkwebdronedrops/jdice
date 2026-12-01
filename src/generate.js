'use strict';
/**
 * src/generate.js — deterministic frame → Lojban string.
 *
 * Emission surface: CANONICAL-EMISSION.md v0.2 (integrator-pinned; supersedes
 * the MODULE-CONTRACT emission-order line). The golden battery's expected
 * strings are the source of truth; the harness compares exact strings.
 *
 *   subject → [cu] → [na] → [tense] → [pre-selbri ka'e] → selbri(+se)
 *           → x2 … xN (FA-tagged, interior zo'e) → modals-with-args
 *
 * The nine rules, as implemented:
 *   1. Tense: bare pu/ba between subject and selbri; present unmarked.
 *   2. Negation: `na` AFTER the subject, BEFORE tense/selbri (mi na pu viska).
 *      One representable scope in v0.2 (pre-selbri); na'e/naku are out of scope.
 *   3. `cu`: emitted IFF the subject is a description/quantifier sumti AND
 *      (no tense cmavo follows OR negation is present). Never after pronouns
 *      or names. [G001 cu vs G009 no-cu; G044 cu before na]
 *   4. Descriptions: `lo <gismu>` / `le <gismu>`, bare, no ku.
 *   5. Articles: default lo; descriptor/quantifier may carry ro lo / su'o lo.
 *   6. Names: `la <name>.` — ALWAYS period-terminated.
 *   7. Interior gaps: nulls BEFORE the first filled post-selbri place are
 *      dropped; nulls BETWEEN filled places become zo'e; a filled place that
 *      is not adjacent to the previous filled place takes its FA tag
 *      (fe/fi/fo/fu). Trailing nulls dropped. [G016 fi, G033 zo'e + fo]
 *   8. Modals: pre-selbri ka'e (capacity, no arg); modals WITH an arg render
 *      post-selbri as `<cmavo> <sumti>` (FR-024), e.g. pi'o lo dakfu.
 *   9. Sentence-final period: NONE is added by the generator. Name sumti carry
 *      their own terminating period (la meris.), which is the only period the
 *      battery surface shows; the battery (source of truth) has no extra
 *      sentence-final period, so none is emitted.
 *
 * SE-conversion (FR-005): selbri may carry {se:'se'|'te'|'ve'|'xe'}. placeArgs
 * are stored in the ORIGINAL gismu order; the generator prepends the SE cmavo
 * and flips place order (se: x1↔x2, te: x1↔x3, ve: x1↔x4, xe: x1↔x5).
 * [G020 te vecnu → mi pu te vecnu lo karce la meris.]
 *
 * Place-args value model (CANONICAL-EMISSION §Place-args — the FR-022 contract
 * extension; validator enforces the same set):
 *   null | '<pronoun>' | 'la meris.' (raw cmene string)
 *   {type:'description', word:'gerku', article?:'lo'|'le'|'ro lo'|"su'o lo"}
 *   {type:'name', word:'meris'}                    → la meris.
 *   {type:'zoi', text:'market'}                    → zoi gy. market gy.
 *   {type:'nu', clause:<Frame>}                    → lo nu <generated> (stretch)
 *   {type:'connective', op:'joi', left, right}     → <sumti> joi <sumti> (stretch)
 *   {type:'tanru', terms:[desc...], be?:<sumti>}   → lo t1 t2 [be <sumti>]
 *     — FR-004 possessive approximation (lo nanmu ponse be le lenjo).
 *       NOTE: semantically loose tanru; poi-clauses replace this in v0.3.
 * Legacy {description:'<gismu-or-english>'} entries are still accepted and
 * route through the same known-brivla / zoi-quote decision.
 *
 * Lujvo via lojban.jvozba(ARRAY) — lowest score wins. Fu'ivla: NOT IMPLEMENTED
 * (policy v0.2); foreign content is zoi-quoted, never borrowed.
 * Modal target indexing: 1-based x-numbers (FR-024 pin).
 *
 * Determinism: no randomness, no dates, no network. Same frame → same string.
 *
 * Papercut shield: the lojban package prints a Cyrillic demo poem on require
 * (ENV-NOTES #1); stdout is swallowed during require and restored afterwards.
 */
const path = require('path');

function requireLojbanQuietly() {
  const stdout = process.stdout;
  const original = stdout.write.bind(stdout);
  stdout.write = () => true; // drop the load-time poem
  try {
    return require('lojban');
  } finally {
    stdout.write = original;
  }
}

const lojban = requireLojbanQuietly();
const { gismuTable } = require('./frame/validate');

const TENSE_CMAVO = { past: 'pu', present: null, future: 'ba' };
// zoi delimiters, first match-free candidate wins (deterministic).
const ZOI_DELIMS = ['gy', 'zoi', 'loj', 'jdice'];
const NUMBER_WORDS = ['no', 'pa', 're', 'ci', 'vo', 'mu', 'xa', 'ze', 'bi', 'so'];
// FA tags for non-adjacent post-selbri places (x2..x5).
const FA_TAGS = { 2: 'fe', 3: 'fi', 4: 'fo', 5: 'fu' };
// SE-conversion place swaps, 0-based indices into placeArgs (FR-005).
const SE_SWAPS = { se: [0, 1], te: [0, 2], ve: [0, 3], xe: [0, 4] };

/** integer → Lojban cardinal (123 → 'pa re ci'). Positive integers only (validated upstream). */
function numberToLojban(n) {
  return String(n)
    .split('')
    .map((d) => NUMBER_WORDS[Number(d)])
    .join(' ');
}

function isKnownBrivla(token) {
  if (gismuTable.has(token)) return true;
  try {
    return Boolean(lojban.xugismu(token) || lojban.xulujvo(token));
  } catch {
    return false;
  }
}

function pickZoiDelimiter(text) {
  for (const d of ZOI_DELIMS) {
    if (!text.includes(d)) return d;
  }
  return ZOI_DELIMS[ZOI_DELIMS.length - 1];
}

function renderZoi(text) {
  const d = pickZoiDelimiter(text);
  return `zoi ${d}. ${text} ${d}.`;
}

/**
 * Resolve the article for a description. `quantifier` is the subject-slot
 * quantifiers.subject spec (legacy machinery: lo|le|number); an explicit
 * descriptor article (lo|le|ro lo|su'o lo) wins unless the slot quantifier
 * is le or a cardinal (subject-only machinery predates descriptor articles).
 */
function resolveArticle(arg, quantifier) {
  if (quantifier) {
    if (quantifier.type === 'le') return 'le';
    if (quantifier.type === 'number') {
      return `${numberToLojban(quantifier.value)} ${arg.article || 'lo'}`;
    }
    if (quantifier.type === 'ro lo' || quantifier.type === "su'o lo") return quantifier.type;
  }
  return arg.article || 'lo';
}

/**
 * Render one sumti slot (CANONICAL-EMISSION §Place-args value model).
 */
function renderSumti(arg, quantifier) {
  if (arg === null || arg === undefined) return "zo'e";
  if (typeof arg === 'string') return arg; // pronoun 'mi' | raw cmene 'la meris.'

  // ── v0.2 typed descriptors ────────────────────────────────────────────
  if (arg.type === 'description') {
    const word = String(arg.word || '').trim();
    if (word === '') throw new Error('generate: description sumti with empty word');
    if (isKnownBrivla(word)) {
      const articleResolved = resolveArticle(arg, quantifier);
      // object cardinals ride the descriptor (subject cardinals use the
      // quantifiers.subject machinery — never both; quantifier wins).
      const cardinal = !(quantifier && quantifier.type === 'number') && Number.isInteger(arg.cardinal)
        ? `${numberToLojban(arg.cardinal)} `
        : '';
      return `${cardinal}${articleResolved} ${word}`;
    }
    // Unknown content: quote it, never borrow it (fu'ivla policy is v0.2).
    const quoted = renderZoi(word);
    return quantifier && quantifier.type === 'number'
      ? `${numberToLojban(quantifier.value)} ${quoted}`
      : quoted;
  }

  if (arg.type === 'name') {
    const word = String(arg.word || '').trim();
    if (word === '') throw new Error('generate: name sumti with empty word');
    return word.endsWith('.') ? `la ${word}` : `la ${word}.`;
  }

  if (arg.type === 'zoi') {
    const text = String(arg.text || '').trim();
    if (text === '') throw new Error('generate: zoi sumti with empty text');
    return renderZoi(text);
  }

  if (arg.type === 'nu') {
    // Abstraction clause (v0.2 stretch machinery). Inner frame generates
    // with the same surface; no sentence-final period inside the abstraction.
    if (!arg.clause || typeof arg.clause !== 'object') {
      throw new Error('generate: nu sumti needs clause:<Frame>');
    }
    return `lo nu ${generate(arg.clause)}`;
  }

  if (arg.type === 'connective') {
    const op = String(arg.op || '').trim();
    if (op === '') throw new Error('generate: connective sumti with empty op');
    return `${renderSumti(arg.left)} ${op} ${renderSumti(arg.right)}`;
  }

  if (arg.type === 'tanru') {
    // FR-004 possessive approximation: lo nanmu ponse be le lenjo.
    // NOTE: semantically loose tanru standing in for a poi-clause;
    // poi-clauses replace this in v0.3 (CANONICAL-EMISSION §Resolved).
    if (!Array.isArray(arg.terms) || arg.terms.length === 0) {
      throw new Error('generate: tanru sumti needs terms:[>=1 description]');
    }
    const words = arg.terms.map((t) => {
      const w = t && typeof t === 'object' ? String(t.word || t.description || '').trim() : '';
      if (w === '') throw new Error('generate: tanru term with empty word');
      return w;
    });
    const head = arg.terms[0];
    const article = head && typeof head === 'object' && head.article ? head.article : 'lo';
    const be = arg.be !== undefined && arg.be !== null ? ` be ${renderSumti(arg.be)}` : '';
    return `${article} ${words.join(' ')}${be}`;
  }

  // ── legacy {description:'...'} (pre-v0.2 interpreter shape) ───────────
  if (typeof arg.description === 'string') {
    const desc = arg.description.trim();
    if (desc === '') throw new Error('generate: empty description sumti');
    const isSingleToken = /^[a-z']+$/.test(desc);
    if (isSingleToken && isKnownBrivla(desc)) {
      const article = quantifier && quantifier.type === 'le' ? 'le' : 'lo';
      if (quantifier && quantifier.type === 'number') return `${numberToLojban(quantifier.value)} ${article} ${desc}`;
      return `${article} ${desc}`;
    }
    const quoted = renderZoi(desc);
    if (quantifier && quantifier.type === 'number') return `${numberToLojban(quantifier.value)} ${quoted}`;
    return quoted;
  }

  throw new Error(`generate: unsupported placeArgs entry — ${JSON.stringify(arg)}`);
}

function resolveSelbri(selbri) {
  const { type, word } = selbri;
  if (type === 'gismu') return word;

  if (type === 'lujvo') {
    // jvozba takes an ARRAY (string input silently returns [] — ENV-NOTES).
    const candidates = lojban.jvozba(word.slice());
    if (!Array.isArray(candidates) || candidates.length === 0) {
      throw new Error(`generate: jvozba produced no lujvo for [${word.join(', ')}]`);
    }
    // Lowest score wins; alphabetical tie-break so equal scores stay deterministic.
    candidates.sort((a, b) => a.score - b.score || (a.lujvo < b.lujvo ? -1 : 1));
    return candidates[0].lujvo;
  }

  if (type === 'fuivla') {
    // NOTE: fu'ivla policy is v0.2 — no type-3 (ci'ai-style) wrapper is emitted yet.
    throw new Error('generate: fuivla selbri not supported in v0 (policy deferred to v0.2)');
  }

  throw new Error(`generate: unknown selbri type ${type}`);
}

function generate(frame) {
  if (frame === null || typeof frame !== 'object') {
    throw new Error('generate: frame must be an object');
  }

  // SE-conversion (FR-005): prepend + flip. placeArgs are stored in the
  // ORIGINAL gismu order; the converted surface reorders them.
  const se = frame.selbri && frame.selbri.se;
  let placeArgs = Array.isArray(frame.placeArgs) ? frame.placeArgs.slice() : [];
  if (se) {
    const swap = SE_SWAPS[se];
    if (!swap) throw new Error(`generate: unknown se conversion '${se}'`);
    const tmp = placeArgs[swap[0]];
    placeArgs[swap[0]] = placeArgs[swap[1]];
    placeArgs[swap[1]] = tmp;
  }
  const selbriWord = resolveSelbri(frame.selbri || {});
  const selbri = se ? `${se} ${selbriWord}` : selbriWord;
  const quantifiers = frame.quantifiers || {};
  const modals = Array.isArray(frame.modals) ? frame.modals : [];

  // Trailing nulls dropped.
  let lastNonNull = -1;
  for (let i = placeArgs.length - 1; i >= 0; i--) {
    if (placeArgs[i] !== null && placeArgs[i] !== undefined) {
      lastNonNull = i;
      break;
    }
  }

  // Subject (x1). A missing x1 is an explicit zo'e rather than a silent drop.
  const subject = lastNonNull === -1 ? null : placeArgs[0];
  const subjectIsDescription =
    subject !== null && typeof subject === 'object'; // descriptor family (incl. tanru)
  const subjectStr = renderSumti(subject, quantifiers.subject);

  const tenseCmavo = frame.tense ? TENSE_CMAVO[frame.tense.time] : null;
  const negated = frame.negation === true;

  // Pre-selbri bare modals (rule 8): ka'e capacity (G029), and pre-selbri
  // cmavo clusters such as "no roi" (G049 frequency). Everything else without
  // an arg renders post-selbri.
  const preSelbriModals = [];
  const postSelbriModals = [];
  for (const mo of modals) {
    if (mo.arg !== undefined && mo.arg !== null) {
      postSelbriModals.push(mo); // arg-carrying modals always render post-selbri
    } else if ((mo.target === 'selbri' || mo.target === undefined) &&
               (mo.cmavo === "ka'e" || /^no roi\b/.test(mo.cmavo))) {
      preSelbriModals.push(mo);
    } else {
      postSelbriModals.push(mo);
    }
  }

  const parts = [];

  // subject
  parts.push(subjectStr);

  // rule 3: cu — description/quantifier subject, and either no tense cmavo
  // separates it from the selbri or negation intervenes (G044: cu na pu).
  // Battery-extension (uncertain-set strings are pinned surface too): the
  // quantifier-prefix subjects no lo / me'i ro lo / za'u re lo take cu even
  // with a following tense (G042, G047, G050), while ro lo does not (G048).
  const subjectArticle =
    subject !== null && typeof subject === 'object' ? subject.article : undefined;
  const cuForQuantifierPrefix =
    subjectArticle === 'no lo' || subjectArticle === "me'i ro lo" || subjectArticle === "za'u re lo";
  if (subjectIsDescription && (!tenseCmavo || negated || cuForQuantifierPrefix)) {
    parts.push('cu');
  }

  // rule 2: negation post-subject, pre-tense.
  if (negated) parts.push('na');

  // rule 1: bare tense.
  if (tenseCmavo) parts.push(tenseCmavo);

  // rule 8: pre-selbri capacity modals.
  for (const mo of preSelbriModals) parts.push(mo.cmavo);

  // selbri
  parts.push(selbri);

  // Post-selbri places x2..lastNonNull (rule 7):
  //   - nulls before the first filled post-selbri place are dropped (G016)
  //   - nulls between filled places become zo'e (G033)
  //   - a filled place not adjacent to the previous filled place takes its
  //     FA tag (fe/fi/fo/fu)
  let firstFilled = -1;
  for (let i = 1; i <= lastNonNull; i++) {
    if (placeArgs[i] !== null && placeArgs[i] !== undefined) { firstFilled = i; break; }
  }
  let prevFilled = 0; // x1 is positionally occupied by the subject
  for (let i = 1; i <= lastNonNull; i++) {
    const arg = placeArgs[i];
    if (arg === null || arg === undefined) {
      if (i > firstFilled) parts.push("zo'e");
      continue;
    }
    if (i !== prevFilled + 1) {
      const tag = FA_TAGS[i + 1];
      if (!tag) throw new Error(`generate: no FA tag for place x${i + 1}`);
      parts.push(tag);
    }
    parts.push(renderSumti(arg, undefined));
    prevFilled = i;
  }

  // Post-selbri modals (rule 8 / FR-024): with arg → "<cmavo> <sumti>".
  for (const mo of postSelbriModals) {
    if (mo.arg !== undefined && mo.arg !== null) {
      parts.push(`${mo.cmavo} ${renderSumti(mo.arg)}`);
    } else if (mo.target === 'selbri' || mo.target === undefined) {
      parts.push(mo.cmavo);
    } else if (Number.isInteger(mo.target)) {
      // 1-based x-number (FR-024 pin). No arg: render the targeted place's
      // sumti ("zo'e" when that place is omitted — say "unspecified").
      const target = placeArgs[mo.target - 1];
      parts.push(`${mo.cmavo} ${renderSumti(target === undefined ? null : target)}`);
    } else {
      throw new Error(`generate: modal target must be a 1-based place index or 'selbri' — got ${JSON.stringify(mo.target)}`);
    }
  }

  return parts.join(' ');
}

module.exports = { generate };
