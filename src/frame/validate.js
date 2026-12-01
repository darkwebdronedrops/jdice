'use strict';
/**
 * src/frame/validate.js — validate a Lojban frame against the extracted lexicon.
 *
 * Frame shape (docs/MODULE-CONTRACT.md + CANONICAL-EMISSION.md v0.2 — the
 * v0.2 place-args value model supersedes the contract's one-line example):
 *   { selbri: { type: 'gismu'|'lujvo'|'fuivla',
 *               word: 'klama' | ['prami','limna'],
 *               se?: 'se'|'te'|'ve'|'xe' },            // FR-005 (gismu only)
 *     placeArgs: [ <sumti>, ... ],                    // see validateSumtiArg
 *     quantifiers?: { subject?: { type: 'lo'|'le'|'number', value?: number } },
 *     tense?: { time: 'past'|'present'|'future' },
 *     negation?: boolean,
 *     modals?: [ { cmavo: 'pi\'o', target?: 2|'selbri', arg?: <sumti> } ] }
 *                                 // target = 1-based x-number (FR-024 pin)
 *
 * <sumti> (CANONICAL-EMISSION §Place-args — FR-022 contract extension):
 *   null | 'mi' | 'la meris.'                       (pronoun / raw cmene)
 *   { description: 'nanmu' }                        (legacy pre-v0.2 shape)
 *   { type: 'description', word, article? }   article: lo|le|ro lo|su'o lo
 *   { type: 'name', word }                          → la <word>.
 *   { type: 'zoi', text }                           → zoi-quoted
 *   { type: 'nu', clause: <Frame> }                 (v0.2 stretch machinery)
 *   { type: 'connective', op, left, right }         (v0.2 stretch machinery)
 *   { type: 'tanru', terms: [desc...], be?: <sumti> }  (FR-004 approximation)
 *
 * Throws (message prefixed with the stage name, per contract) on the first
 * problem found; returns true when the frame is well-formed.
 *
 * Place-count policy:
 *   - gismu: placeArgs.length must be <= the recorded place count.
 *     Shorter is fine — trailing places are elliptically omitted (nulls or
 *     simply absent).
 *   - lujvo: place counts depend on the place-merging of the components,
 *     which v0 does not compute — only the components' gismu-hood is checked.
 *   - fu'ivla: not supported in v0 (policy deferred to v0.2) — always throws.
 */
const path = require('path');

const GISMU_PATH = path.join(__dirname, '..', '..', 'data', 'gismu.json');
const gismuTable = new Map(require(GISMU_PATH).map((r) => [r.word, r]));

const SELBRI_TYPES = ['gismu', 'lujvo', 'fuivla'];
const SE_CMAVO = ['se', 'te', 've', 'xe'];
const DESCRIPTION_ARTICLES = ['lo', 'le', 'ro lo', "su'o lo", 'no lo', "me'i ro lo", "za'u re lo"];

function fail(msg) {
  throw new Error(`frame: ${msg}`);
}

/** Validate one placeArgs entry against the v0.2 place-args value model
 *  (CANONICAL-EMISSION §Place-args — FR-022: the validator must accept every
 *  listed value type; strict rejection here was the interpreter→frame
 *  boundary break that blocked all object/name sentences). */
function validateSumtiArg(arg, i) {
  if (arg === null || arg === undefined) return;
  if (typeof arg === 'string') {
    if (arg.trim() === '') fail(`placeArgs[${i}] is an empty string`);
    return;
  }
  if (typeof arg !== 'object') {
    fail(`placeArgs[${i}] must be null, a string, or a typed sumti object — got ${JSON.stringify(arg)}`);
  }

  // legacy pre-v0.2 shape: { description: '<gismu or english>' }
  if (arg.description !== undefined && arg.type === undefined) {
    if (typeof arg.description !== 'string' || arg.description.trim() === '') {
      fail(`placeArgs[${i}].description is empty`);
    }
    return;
  }

  switch (arg.type) {
    case 'description': {
      if (typeof arg.word !== 'string' || arg.word.trim() === '') {
        fail(`placeArgs[${i}] description sumti needs a non-empty word`);
      }
      if (arg.article !== undefined && !DESCRIPTION_ARTICLES.includes(arg.article)) {
        fail(`placeArgs[${i}] description article must be lo|le|ro lo|su'o lo|no lo|me'i ro lo|za'u re lo — got '${arg.article}'`);
      }
      if (arg.cardinal !== undefined && (!Number.isInteger(arg.cardinal) || arg.cardinal < 1)) {
        fail(`placeArgs[${i}] description cardinal must be a positive integer — got ${JSON.stringify(arg.cardinal)}`);
      }
      return;
    }
    case 'name': {
      if (typeof arg.word !== 'string' || arg.word.trim() === '') {
        fail(`placeArgs[${i}] name sumti needs a non-empty word`);
      }
      return;
    }
    case 'zoi': {
      if (typeof arg.text !== 'string' || arg.text.trim() === '') {
        fail(`placeArgs[${i}] zoi sumti needs non-empty text`);
      }
      return;
    }
    case 'nu': {
      if (arg.clause === null || typeof arg.clause !== 'object') {
        fail(`placeArgs[${i}] nu sumti needs clause:<Frame>`);
      }
      validate(arg.clause); // nested frame must itself be well-formed
      return;
    }
    case 'connective': {
      if (typeof arg.op !== 'string' || arg.op.trim() === '') {
        fail(`placeArgs[${i}] connective sumti needs a non-empty op`);
      }
      validateSumtiArg(arg.left, `${i}.left`);
      validateSumtiArg(arg.right, `${i}.right`);
      return;
    }
    case 'tanru': {
      // FR-004 possessive approximation (lo nanmu ponse be le lenjo).
      // NOTE: poi-clauses replace this in v0.3.
      if (!Array.isArray(arg.terms) || arg.terms.length === 0) {
        fail(`placeArgs[${i}] tanru sumti needs terms:[>=1 description]`);
      }
      arg.terms.forEach((t, j) => {
        const w = t && typeof t === 'object' ? (t.word || t.description) : undefined;
        if (typeof w !== 'string' || w.trim() === '') {
          fail(`placeArgs[${i}].terms[${j}] must be a description with a word`);
        }
      });
      if (arg.be !== undefined && arg.be !== null) validateSumtiArg(arg.be, `${i}.be`);
      return;
    }
    default:
      fail(`placeArgs[${i}] has unknown sumti type '${arg.type}' — got ${JSON.stringify(arg)}`);
  }
}

function validate(frame) {
  if (frame === null || typeof frame !== 'object') fail('frame must be an object');

  const { selbri } = frame;
  if (selbri === null || typeof selbri !== 'object') fail('selbri must be {type, word}');
  const { type, word } = selbri;
  if (!SELBRI_TYPES.includes(type)) fail(`unknown selbri type '${type}'`);

  // FR-005 SE-conversion: selbri.se field; the generator prepends + flips.
  if (selbri.se !== undefined) {
    if (!SE_CMAVO.includes(selbri.se)) fail(`selbri.se must be one of ${SE_CMAVO.join('|')} — got '${selbri.se}'`);
    if (type !== 'gismu') fail('selbri.se (SE-conversion) is supported on gismu selbri only in v0.2');
  }

  if (type === 'gismu') {
    if (typeof word !== 'string' || word.trim() === '') fail("gismu selbri needs a word string");
    if (/\s/.test(word.trim())) fail(`gismu selbri word must be a bare gismu (use selbri.se for SE-conversion, not '${word}')`);
    const rec = gismuTable.get(word);
    if (!rec) fail(`unknown gismu '${word}' (not in data/gismu.json)`);
  } else if (type === 'lujvo') {
    if (!Array.isArray(word) || word.length < 2 || !word.every((w) => typeof w === 'string' && w.length > 0)) {
      fail("lujvo selbri needs word: [gismu, gismu, ...] (array of >= 2 strings)");
    }
    for (const comp of word) {
      if (!gismuTable.has(comp)) fail(`lujvo component '${comp}' is not a known gismu`);
    }
  } else if (type === 'fuivla') {
    fail("fuivla selbri not supported in v0 (fu'ivla policy deferred to v0.2)");
  }

  const placeArgs = frame.placeArgs;
  if (!Array.isArray(placeArgs)) fail('placeArgs must be an array');
  placeArgs.forEach(validateSumtiArg);

  if (type === 'gismu') {
    const rec = gismuTable.get(word);
    if (rec) {
      // Arity is checked against the EFFECTIVE length (last non-null slot):
      // trailing nulls are elliptical omission, not place assignments. The
      // interpreter conventionally builds 5-slot arrays; a frame that FILLS
      // a place beyond the gismu's arity is the real defect.
      let effective = 0;
      for (let i = placeArgs.length - 1; i >= 0; i--) {
        if (placeArgs[i] !== null && placeArgs[i] !== undefined) { effective = i + 1; break; }
      }
      if (effective > rec.places) {
        fail(`'${word}' has ${rec.places} places; placeArgs fills ${effective} slots`);
      }
    }
  }

  if (frame.negation !== undefined && typeof frame.negation !== 'boolean') {
    fail('negation must be a boolean');
  }

  if (frame.tense !== undefined) {
    const t = frame.tense;
    if (t === null || typeof t !== 'object') fail('tense must be {time: ...}');
    if (!['past', 'present', 'future'].includes(t.time)) fail(`tense.time must be past|present|future — got '${t.time}'`);
  }

  if (frame.quantifiers !== undefined) {
    const q = frame.quantifiers;
    if (q === null || typeof q !== 'object') fail('quantifiers must be an object');
    if (q.subject !== undefined) {
      const s = q.subject;
      if (s === null || typeof s !== 'object') fail('quantifiers.subject must be an object');
      if (!['lo', 'le', 'number'].includes(s.type)) fail(`quantifiers.subject.type must be lo|le|number — got '${s.type}'`);
      if (s.type === 'number' && (!Number.isInteger(s.value) || s.value < 1)) {
        fail('quantifiers.subject.value must be a positive integer');
      }
    }
  }

  if (frame.modals !== undefined) {
    if (!Array.isArray(frame.modals)) fail('modals must be an array');
    frame.modals.forEach((mo, i) => {
      if (mo === null || typeof mo !== 'object') fail(`modals[${i}] must be an object`);
      if (typeof mo.cmavo !== 'string' || mo.cmavo.trim() === '') fail(`modals[${i}].cmavo must be a non-empty string`);
      // FR-024: target is pinned to 1-based x-numbers ('selbri' for selbri
      // attachment); an optional arg carries the modal's own sumti.
      if (!(mo.target === undefined || mo.target === 'selbri' || (Number.isInteger(mo.target) && mo.target >= 1))) {
        fail(`modals[${i}].target must be a 1-based place index (>= 1) or 'selbri' — got ${JSON.stringify(mo.target)}`);
      }
      if (mo.arg !== undefined && mo.arg !== null) validateSumtiArg(mo.arg, `modals[${i}].arg`);
    });
  }

  return true;
}

module.exports = { validate, gismuTable, GISMU_PATH };
