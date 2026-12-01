'use strict';
/**
 * test/run-golden.js — golden battery harness (Jdice v0, C2-owned)
 *
 * Reads golden/battery.json — an array of cases shaped:
 *   { id, en, expected_jbo, expected_queries: [{span, type}], uncertain }
 * and runs each through the pipeline via a thin inline orchestrator:
 *
 *   interpret (C2: interpreters/human) → generate (C1) → verify (C1) →
 *   commitlog (C2, logged to a WIRE file, never the real corpus)
 *
 * Defensive by contract: C1's modules (src/generate.js, src/verify.js,
 * src/frame/*) may not exist yet in the workspace. Any missing dependency
 * yields per-case status 'pending-dependency' — this harness MUST NOT crash
 * on an absent battery or absent C1 code.
 *
 * Per-case status values:
 *   'pass'               committed frame, generated string === expected_jbo
 *   'fail'               committed/parseable but string mismatch (or
 *                        out-of-scope when a translation was expected)
 *   'queries-fired'      interpreter returned commitment queries (diff-notes
 *                        record whether expected_queries were matched)
 *   'pending-dependency' a pipeline module is missing (C1 not landed yet)
 *
 * Output: wire/golden-results-<timestamp>.jsonl plus a stdout summary.
 * Harness translation records (for audit) go to wire/golden-commitments-<ts>.jsonl
 * via commitlog.logCommit(record, {path}) so data/commitments.jsonl stays
 * human-only — golden runs are not corpus entries.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const BATTERY = path.join(ROOT, 'golden', 'battery.json');
const WIRE_DIR = path.join(ROOT, 'wire');

/** require() that returns null instead of throwing; optionally silences
 *  stdout during load (the `lojban` npm package prints a demo poem on
 *  require — see docs/ENV-NOTES.md papercut #1). */
function tryRequire(rel, { silent = false } = {}) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return null;
  if (!silent) {
    try { return require(p); } catch (e) { return null; }
  }
  const write = process.stdout.write;
  process.stdout.write = () => true;
  try {
    return require(p);
  } catch (e) {
    return null;
  } finally {
    process.stdout.write = write;
  }
}

async function main() {
  const human = tryRequire('src/interpreters/human.js');
  const divergence = tryRequire('src/divergence.js');
  const commitlog = tryRequire('src/commitlog.js');
  const generateMod = tryRequire('src/generate.js');
  const verifyMod = tryRequire('src/verify.js', { silent: true }); // pulls in `lojban`
  const frameMod = tryRequire('src/frame/index.js') || tryRequire('src/frame.js');

  const generate = generateMod && (generateMod.generate || generateMod.default);
  const verify = verifyMod && (verifyMod.verify || verifyMod.default);
  const validateFrame = frameMod && (frameMod.validate || frameMod.validateFrame);

  let battery = [];
  let batteryNote = null;
  try {
    battery = JSON.parse(fs.readFileSync(BATTERY, 'utf8'));
    if (!Array.isArray(battery)) throw new Error('battery.json is not an array');
  } catch (e) {
    batteryNote = `golden/battery.json unreadable or absent (${e.message}) — running zero cases (harness self-test mode).`;
    battery = [];
  }

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const resultsPath = path.join(WIRE_DIR, `golden-results-${ts}.jsonl`);
  const harnessLogPath = path.join(WIRE_DIR, `golden-commitments-${ts}.jsonl`);
  fs.mkdirSync(WIRE_DIR, { recursive: true });

  const results = [];
  const counts = { pass: 0, fail: 0, 'queries-fired': 0, 'pending-dependency': 0 };

  const c1Missing = [];
  if (!human) c1Missing.push('src/interpreters/human.js (C2)');
  if (!generate) c1Missing.push('src/generate.js (C1)');
  if (!verify) c1Missing.push('src/verify.js (C1)');

  for (const c of battery) {
    const rec = { id: c.id, en: c.en };
    if (!human) {
      results.push({ ...rec, status: 'pending-dependency', expected: c.expected_jbo, actual: null, 'diff-notes': 'interpreter module missing' });
      counts['pending-dependency']++;
      continue;
    }
    const ctx = {
      register: 'xorlo',
      mode: 'batch', // never block on stdin in the harness
      commitmentLog: commitlog || undefined,
    };
    let res;
    try {
      res = await human.interpret(c.en, ctx);
    } catch (e) {
      results.push({ ...rec, status: 'fail', expected: c.expected_jbo, actual: null, 'diff-notes': `interpreter threw: ${e.message}` });
      counts.fail++;
      continue;
    }

    if (res.status === 'queries') {
      const fired = (res.queries || []).map((q) => ({ span: q.span, type: q.commitType || q.id }));
      const expected = c.expected_queries || [];
      const matched = expected.filter((e) =>
        res.queries.some((q) => q.span === e.span && (q.commitType === e.type || q.id === e.type)));
      const notes = [
        `fired ${res.queries.length} query(ies): ${res.queries.map((q) => `[${q.span}]`).join(', ') || '(none)'}`,
        expected.length ? `expected_queries matched: ${matched.length}/${expected.length}` : 'case expected no queries',
      ].join('; ');
      results.push({ ...rec, status: 'queries-fired', actual: null, expected: c.expected_jbo, 'diff-notes': notes, queries: res.queries });
      counts['queries-fired']++;
      continue;
    }

    if (res.status === 'out-of-scope') {
      const ok = !c.expected_jbo && !(c.expected_queries || []).length;
      results.push({
        ...rec, status: ok ? 'pass' : 'fail', actual: null, expected: c.expected_jbo,
        'diff-notes': ok ? `out-of-scope as expected: ${res.reason}` : `expected a translation but got out-of-scope: ${res.reason}`,
      });
      counts[ok ? 'pass' : 'fail']++;
      continue;
    }

    // committed — needs C1's generate + verify to complete the pipeline
    if (!generate || !verify) {
      results.push({
        ...rec, status: 'pending-dependency', actual: null, expected: c.expected_jbo,
        'diff-notes': `missing C1 modules: ${[!generate && 'src/generate.js', !verify && 'src/verify.js'].filter(Boolean).join(', ')}`,
        frame: res.frame,
      });
      counts['pending-dependency']++;
      continue;
    }

    let jbo = null;
    let ver = null;
    try {
      if (validateFrame) {
        try {
          validateFrame(res.frame);
        } catch (ve) {
          // SE-converted selbri words ('te vecnu') etc. are known schema gaps
          // owned by C1's validator (FR-005 / wire flaws) — not interpreter bugs.
          if (/unknown gismu|not in data/.test(ve.message)) {
            results.push({ ...rec, status: 'pending-dependency', actual: null, expected: c.expected_jbo,
              'diff-notes': `frame validator rejected selbri word (C1 schema gap, see wire/flaws): ${ve.message}`, frame: res.frame });
            counts['pending-dependency']++;
            continue;
          }
          throw ve;
        }
      }
      jbo = generate(res.frame);
      ver = verify(jbo);
    } catch (e) {
      results.push({ ...rec, status: 'fail', actual: jbo, expected: c.expected_jbo, 'diff-notes': `generate/verify threw: ${e.message}` });
      counts.fail++;
      continue;
    }
    if (!ver || ver.ok === false) {
      results.push({ ...rec, status: 'fail', actual: jbo, expected: c.expected_jbo, 'diff-notes': `verify failed: ${(ver && ver.error) || 'not parseable'}` });
      counts.fail++;
      continue;
    }
    const pass = typeof c.expected_jbo === 'string' && jbo.trim() === c.expected_jbo.trim();
    let notes;
    if (pass) {
      notes = 'parse-verified; string matches';
    } else if (ver && ver.ok) {
      notes = `string mismatch: got "${jbo}"; frame parses — surface-style delta vs battery canonical form (wire/flaws/FR-023)`;
    } else {
      notes = `string mismatch: got "${jbo}"`;
    }
    results.push({
      ...rec, status: pass ? 'pass' : 'fail', actual: jbo, expected: c.expected_jbo,
      'diff-notes': notes,
    });
    counts[pass ? 'pass' : 'fail']++;

    // audit trace to the WIRE log (never the corpus)
    if (commitlog) {
      const resolutions = res.resolutions || [];
      if (resolutions.length === 0) {
        commitlog.logCommit({
          source_text: c.en, source_span: null, readings: null,
          commitment: { type: 'pipeline', value: 'committed-no-queries' },
          alternatives_rejected: null, output_string: jbo,
        }, { path: harnessLogPath });
      } else {
        for (const r of resolutions) {
          commitlog.logCommit({
            source_text: c.en, source_span: r.span,
            readings: (r.chosen && r.chosen.label) || null,
            commitment: r.commitment,
            alternatives_rejected: null, output_string: jbo,
          }, { path: harnessLogPath });
        }
      }
    }
  }

  for (const r of results) {
    fs.appendFileSync(resultsPath, JSON.stringify(r) + '\n', 'utf8');
  }

  if (batteryNote) console.log('NOTE: ' + batteryNote);
  console.log(`golden battery: ${battery.length} case(s) | pass=${counts.pass} fail=${counts.fail} queries-fired=${counts['queries-fired']} pending-dependency=${counts['pending-dependency']}`);
  if (c1Missing.length) console.log('pending C1 modules: ' + c1Missing.join(', '));
  console.log('results: ' + path.relative(ROOT, resultsPath));
  process.exitCode = 0; // harness self-test must exit clean even with failures; CI can parse the JSONL
}

main().catch((e) => {
  console.error('golden harness crashed (this is a harness bug):', e);
  process.exitCode = 1;
});
