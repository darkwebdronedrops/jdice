'use strict';
/**
 * src/commitlog.js — commitment log (Jdice v0, C2-owned)
 *
 * Schema per spec/SPEC-v0.1.md §"Commitment log schema", with input_hash
 * added per build task: sha256 of the NORMALIZED source_text.
 *
 *   { id, ts, pipeline_version, source_text, source_span, readings,
 *     commitment:{type,value}, alternatives_rejected, output_string, input_hash }
 *
 * NORMALIZATION for input_hash (documented choice): NFC, trim, collapse
 * internal whitespace runs to single spaces. Case is preserved (names are
 * load-bearing). Same normalization is applied by the golden harness so a
 * record's hash is reproducible across runs.
 *
 * loadProfile() — v0 aggregation (documented choice): group commitment
 * records by commitment.type; count commitment.value occurrences; emit for
 * each type a bucket { <value>: fraction, _count: n } where fraction =
 * count(value)/n. Types/values with no records are absent. Returns {} when
 * the log file is missing/unreadable/empty — the trust-defaults slider then
 * has nothing to learn and interpret() falls back to strict querying.
 * Thresholds for ACTING on a profile (≥3 commitments, top frequency ≥0.6)
 * live in interpreters/human.js, not here — this module only aggregates.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LOG_PATH = path.join(__dirname, '..', 'data', 'commitments.jsonl');
const PIPELINE_VERSION = '0.1.0';

function normalizeForHash(s) {
  return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
}

function inputHash(sourceText) {
  return crypto.createHash('sha256').update(normalizeForHash(sourceText), 'utf8').digest('hex');
}

/**
 * logCommit(record, opts?) → the full record written (with filled fields).
 * Appends ONE JSON line — the log is append-only, no rewriting, no dedup;
 * re-runs produce new records and that is by design (the corpus is a trace).
 * Optional opts.path overrides the target file (the golden harness uses this
 * to keep test runs out of the real corpus).
 */
function logCommit(record, opts = {}) {
  if (!record || typeof record !== 'object') throw new Error('commitlog: record must be an object');
  const out = {
    id: record.id || crypto.randomUUID(),
    ts: record.ts || new Date().toISOString(),
    pipeline_version: record.pipeline_version || PIPELINE_VERSION,
    source_text: record.source_text,
    source_span: record.source_span,
    readings: record.readings,
    commitment: record.commitment,
    alternatives_rejected: record.alternatives_rejected,
    output_string: record.output_string,
    input_hash: record.input_hash || inputHash(record.source_text),
  };
  const file = opts.path || LOG_PATH;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(out) + '\n', 'utf8');
  return out;
}

/** Read + parse the JSONL log. Tolerant: skips blank lines and bad lines. */
function readLog(file = LOG_PATH) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return []; // missing/unreadable → no history
  }
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t));
    } catch (e) {
      /* skip corrupt line — append-only logs must survive partial writes */
    }
  }
  return out;
}

/**
 * loadProfile() → { <commitment.type>: { <value>: fraction, _count: n } } | {}
 * Aggregation chosen for v0: pure frequency of committed VALUES per TYPE.
 * This is the minimal honest signal for the trust slider — no smoothing, no
 * cross-type inference. Downstream policy (confidence thresholds) is the
 * interpreter's business.
 */
function loadProfile(file = LOG_PATH) {
  const records = readLog(file);
  const counts = new Map(); // type → Map(value → n)
  for (const r of records) {
    const c = r && r.commitment;
    if (!c || typeof c.type === 'undefined' || typeof c.value === 'undefined') continue;
    if (!counts.has(c.type)) counts.set(c.type, new Map());
    const bucket = counts.get(c.type);
    bucket.set(c.value, (bucket.get(c.value) || 0) + 1);
  }
  const profile = {};
  for (const [type, bucket] of counts) {
    let n = 0;
    for (const v of bucket.values()) n += v;
    const entry = { _count: n };
    for (const [value, cnt] of bucket) entry[value] = cnt / n;
    profile[type] = entry;
  }
  return profile;
}

module.exports = { logCommit, loadProfile, readLog, inputHash, normalizeForHash, PIPELINE_VERSION };
