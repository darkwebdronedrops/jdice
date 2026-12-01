'use strict';
/**
 * src/generate.js — deterministic frame → Lojban string.
 *
 * Contract (docs/MODULE-CONTRACT.md):
 *   generate(frame) → string
 *   Emission order: negation → tense → quantified sumti in place order → selbri → modals.
 *   Lujvo via lojban.jvozba(ARRAY) — lowest score wins.
 *
 * Design decisions (ambiguities resolved — see C1 report):
 *   - negation + tense are emitted clause-initially with "ku" ("na ku pu ku mi klama")
 *     so the contract's fixed order stays grammatical.
 *   - present tense is unmarked in Lojban → emits nothing (deterministic).
 *   - placeArgs shorter than the place structure: trailing nulls/absents are dropped;
 *     interior nulls become "zo'e" so later places stay aligned.
 *   - {description} sumti: if the description is a single token naming a known
 *     gismu/lujvo it becomes an ordinary description sumti ("lo zarci" — xorlo);
 *     otherwise it is quoted verbatim with zoi (parse-safe for arbitrary English,
 *     fu'ivla policy is deferred to v0.2 so foreign content is NOT borrowed).
 *   - quantifiers.subject applies only to placeArgs[0]; type 'number' prefixes a
 *     cardinal ("ci lo zarci"); 'lo'/'le' select the article for description sumti.
 *   - modals: {cmavo, target:'selbri'} → bare cmavo after the selbri;
 *     {cmavo, target:i} → "cmavo <sumti of place i>", with "zo'e" when that place
 *     is null (an explicit "unspecified" beats silently dropping the modal).
 *   - fu'ivla: NOT IMPLEMENTED — throws. Fu'ivla policy is v0.2.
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

/**
 * Render one sumti slot.
 *   quantifier: the quantifiers.subject spec if this is slot 0, else undefined.
 */
function renderSumti(arg, quantifier) {
  if (typeof arg === 'string') return arg;

  const desc = arg.description.trim();
  const isSingleToken = /^[a-z']+$/.test(desc);

  if (isSingleToken && isKnownBrivla(desc)) {
    const article = quantifier && quantifier.type === 'le' ? 'le' : 'lo';
    if (quantifier && quantifier.type === 'number') return `${numberToLojban(quantifier.value)} ${article} ${desc}`;
    return `${article} ${desc}`;
  }

  // Uncommitted / non-Lojban content: quote it, never borrow it (fu'ivla = v0.2).
  const d = pickZoiDelimiter(desc);
  const quoted = `zoi ${d}. ${desc} ${d}.`;
  if (quantifier && quantifier.type === 'number') return `${numberToLojban(quantifier.value)} ${quoted}`;
  return quoted;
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

  const selbri = resolveSelbri(frame.selbri || {});
  const placeArgs = Array.isArray(frame.placeArgs) ? frame.placeArgs : [];
  const quantifiers = frame.quantifiers || {};
  const modals = Array.isArray(frame.modals) ? frame.modals : [];

  const parts = [];

  // 1. negation — clause-initial "na ku" (bridi negation)
  if (frame.negation === true) parts.push('na ku');

  // 2. tense — clause-initial "<pu|ba> ku"; present/absent = unmarked
  const tenseCmavo = frame.tense ? TENSE_CMAVO[frame.tense.time] : null;
  if (tenseCmavo) parts.push(`${tenseCmavo} ku`);

  // 3. sumti in place order — trailing nulls dropped, interior nulls → zo'e
  let lastNonNull = -1;
  for (let i = placeArgs.length - 1; i >= 0; i--) {
    if (placeArgs[i] !== null && placeArgs[i] !== undefined) {
      lastNonNull = i;
      break;
    }
  }
  for (let i = 0; i <= lastNonNull; i++) {
    const arg = placeArgs[i];
    if (arg === null || arg === undefined) {
      parts.push("zo'e");
    } else {
      parts.push(renderSumti(arg, i === 0 ? quantifiers.subject : undefined));
    }
  }

  // 4. selbri
  parts.push(selbri);

  // 5. modals
  for (const mo of modals) {
    if (mo.target === 'selbri') {
      parts.push(mo.cmavo);
    } else if (Number.isInteger(mo.target)) {
      const target = placeArgs[mo.target];
      const sumti =
        target === null || target === undefined
          ? "zo'e" // modal points at an omitted place: say "unspecified", don't drop it
          : renderSumti(target, mo.target === 0 ? quantifiers.subject : undefined);
      parts.push(`${mo.cmavo} ${sumti}`);
    }
  }

  return parts.join(' ');
}

module.exports = { generate };
