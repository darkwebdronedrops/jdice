'use strict';
/**
 * src/verify.js — the grammar gate.
 *
 * Contract (docs/MODULE-CONTRACT.md):
 *   verify(jboString) → { ok: boolean, error?: string, tree?: any }
 *   via lojban.romoi_lahi_cmaxes. Non-parse = fail, always.
 *
 * "tcini === 'snada'" is a successful camxes-family parse (ENV-NOTES).
 * Papercut found while testing (undocumented in ENV-NOTES): the bundled Peggy
 * grammar tokenizes inter-word WHITESPACE as ["drata", " "] nodes and absorbs
 * arbitrary junk the same way (["drata", " ###"], ["drata", "!!!"]). So a bare
 * tcini check is not a strict gate — this module additionally walks the tree
 * and fails on any drata node whose content is not pure whitespace. For a
 * commitment engine, garbage-tolerant parse ≠ parse.
 *
 * The syntax tree ('te spuda') is attached on success.
 * Papercut shield: stdout is swallowed while requiring lojban (Cyrillic poem).
 */
function requireLojbanQuietly() {
  const stdout = process.stdout;
  const original = stdout.write.bind(stdout);
  stdout.write = () => true;
  try {
    return require('lojban');
  } finally {
    stdout.write = original;
  }
}

const lojban = requireLojbanQuietly();

/** True for drata content that is legitimate Lojban orthography: whitespace and
 *  pauses (`.` and `,` are pause markers in Lojban, not junk). Anything else
 *  (e.g. `###`, `!!!`, digits, foreign punctuation) is treated as unparseable. */
const ORTHOGRAPHY = /^[.,\s]+$/;

/** Recursively find the first junk drata node (non-orthography content). */
function findJunk(node) {
  if (!Array.isArray(node)) return null;
  if (node[0] === 'drata') {
    const content = typeof node[1] === 'string' ? node[1] : '';
    if (content !== '' && !ORTHOGRAPHY.test(content)) return content;
    return null;
  }
  for (const child of node) {
    const found = findJunk(child);
    if (found !== null) return found;
  }
  return null;
}

function verify(jboString) {
  if (typeof jboString !== 'string' || jboString.trim() === '') {
    return { ok: false, error: 'verify: empty or non-string input' };
  }
  let result;
  try {
    result = lojban.romoi_lahi_cmaxes(jboString);
  } catch (e) {
    return { ok: false, error: `verify: parser threw — ${e.message}` };
  }
  if (!result || result.tcini !== 'snada') {
    const tcini = result && result.tcini !== undefined ? result.tcini : 'no-result';
    return { ok: false, error: `verify: parse failed (tcini '${tcini}') for: ${jboString}` };
  }
  const junk = findJunk(result['te spuda']);
  if (junk !== null) {
    return { ok: false, error: `verify: unparseable content (drata '${junk}') in: ${jboString}` };
  }
  return { ok: true, tree: result['te spuda'] };
}

module.exports = { verify };
