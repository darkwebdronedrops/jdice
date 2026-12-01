'use strict';
/**
 * src/frame/validate.js — validate a Lojban frame against the extracted lexicon.
 *
 * Frame shape (docs/MODULE-CONTRACT.md):
 *   { selbri: { type: 'gismu'|'lujvo'|'fuivla', word: 'klama' | ['prami','limna'] },
 *     placeArgs: [ 'mi' | { description: '...' } | null, ... ],
 *     quantifiers?: { subject?: { type: 'lo'|'le'|'number', value?: number } },
 *     tense?: { time: 'past'|'present'|'future' },
 *     negation?: boolean,
 *     modals?: [ { cmavo: 'pi\'o', target: 2 | 'selbri' } ] }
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

function fail(msg) {
  throw new Error(`frame: ${msg}`);
}

function validateSumtiArg(arg, i) {
  if (arg === null || arg === undefined) return;
  if (typeof arg === 'string') {
    if (arg.trim() === '') fail(`placeArgs[${i}] is an empty string`);
    return;
  }
  if (typeof arg === 'object' && typeof arg.description === 'string') {
    if (arg.description.trim() === '') fail(`placeArgs[${i}].description is empty`);
    return;
  }
  fail(`placeArgs[${i}] must be null, a string, or {description: string} — got ${JSON.stringify(arg)}`);
}

function validate(frame) {
  if (frame === null || typeof frame !== 'object') fail('frame must be an object');

  const { selbri } = frame;
  if (selbri === null || typeof selbri !== 'object') fail('selbri must be {type, word}');
  const { type, word } = selbri;
  if (!SELBRI_TYPES.includes(type)) fail(`unknown selbri type '${type}'`);

  if (type === 'gismu') {
    if (typeof word !== 'string' || word.trim() === '') fail("gismu selbri needs a word string");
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
    if (rec && placeArgs.length > rec.places) {
      fail(`'${word}' has ${rec.places} places; placeArgs has ${placeArgs.length} entries`);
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
      if (!(mo.target === 'selbri' || (Number.isInteger(mo.target) && mo.target >= 0))) {
        fail(`modals[${i}].target must be a place index (>= 0) or 'selbri'`);
      }
    });
  }

  return true;
}

module.exports = { validate, gismuTable, GISMU_PATH };
