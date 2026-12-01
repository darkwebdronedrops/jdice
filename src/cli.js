'use strict';
/**
 * src/cli.js — Jdice v0.1 command line.
 *
 *   node src/cli.js "English sentence"            interactive (queries answered on stdin)
 *   node src/cli.js --batch [file]                JSONL results on stdout (diagnostics → stderr)
 *   node src/cli.js --trust "English sentence"    auto-commit learned defaults, no asking
 *
 * Pipeline per input: interpret → validate → generate → verify → print/log.
 * A generated string that fails verify() is never printed as output — the parse
 * error goes to stderr and the process exits non-zero (hard rule).
 *
 * Pluggable parts degrade gracefully while C2's modules are unwritten:
 *   - src/interpreters/human.js  (required per contract; named in the error if absent)
 *   - src/commitlog.js           (logging is skipped with a stderr note if absent)
 *
 * Output hygiene (ENV-NOTES papercut #1): the lojban package's load-time poem is
 * swallowed by the loader in generate/verify; in --batch mode stdout carries
 * ONLY JSONL — every human-facing line goes to stderr.
 */
const fs = require('fs');
const crypto = require('crypto');
const readline = require('readline');
const path = require('path');

const { generate } = require('./generate');
const { verify } = require('./verify');
const { validate } = require('./frame/validate');

const GISMU = require(path.join(__dirname, '..', 'data', 'gismu.json'));

const PIPELINE_VERSION = '0.1.0';

// ---- graceful requires (C2 modules may not exist yet) ----

function tryRequire(rel) {
  try {
    return { mod: require(rel), error: null };
  } catch (e) {
    // missing (MODULE_NOT_FOUND) or not-yet-loadable (e.g. C2 mid-edit syntax error)
    return { mod: null, error: e };
  }
}

const humanR = tryRequire('./interpreters/human');
const human = humanR.mod;
const commitlogR = tryRequire('./commitlog');
const commitlog = commitlogR.mod;

function missingModule(name, loadError) {
  let msg = `jdice: required module '${name}' is not available yet (Coder 2 owns it). Pipeline cannot interpret without it.`;
  if (loadError && loadError.code !== 'MODULE_NOT_FOUND') {
    const detail = String(loadError.message || loadError).split('\n')[0];
    msg += ` Note: the file exists but failed to load — ${detail}`;
  }
  return msg;
}

// ---- helpers ----

function deepMerge(base, patch) {
  if (patch === undefined || patch === null) return base;
  if (Array.isArray(patch)) return patch.slice();
  if (typeof patch === 'object' && typeof base === 'object' && base !== null && !Array.isArray(base)) {
    const out = { ...base };
    for (const k of Object.keys(patch)) out[k] = deepMerge(base[k], patch[k]);
    return out;
  }
  return patch;
}

function normalizeInput(s) {
  return String(s).trim().replace(/\s+/g, ' ');
}

function inputHash(s) {
  return crypto.createHash('sha256').update(normalizeInput(s)).digest('hex');
}

function buildRecord(sourceText, extra) {
  return {
    id: crypto.randomUUID(),
    ts: new Date().toISOString(),
    pipeline_version: PIPELINE_VERSION,
    source_text: sourceText,
    input_hash: inputHash(sourceText),
    ...extra,
  };
}

function logIfAvailable(record) {
  if (!commitlog || typeof commitlog.logCommit !== 'function') return false;
  commitlog.logCommit(record);
  return true;
}

function makeCtx(mode, trust) {
  const ctx = {
    gismu: GISMU,
    commitmentLog: commitlog || null,
    register: 'xorlo',
    mode, // 'interactive' | 'batch' (contract)
    trust: Boolean(trust),
  };
  if (trust && commitlog && typeof commitlog.loadProfile === 'function') {
    try {
      ctx.profile = commitlog.loadProfile() || {};
    } catch {
      ctx.profile = {};
    }
  }
  return ctx;
}

/** interpret one line; never throws. */
async function interpretLine(text, ctx) {
  if (!human || typeof human.interpret !== 'function') {
    return { status: 'error', error: missingModule('./interpreters/human (src/interpreters/human.js)', humanR.error) };
  }
  try {
    return await human.interpret(text, ctx);
  } catch (e) {
    return { status: 'error', error: `interpreter threw: ${e.message}` };
  }
}

/** frame → string, with validate+verify gate. Returns {ok, output} or {ok:false, error}. */
function realizeFrame(frame) {
  try {
    validate(frame);
  } catch (e) {
    return { ok: false, error: e.message };
  }
  let output;
  try {
    output = generate(frame);
  } catch (e) {
    return { ok: false, error: e.message };
  }
  const check = verify(output);
  if (!check.ok) return { ok: false, error: check.error, output };
  return { ok: true, output };
}

/** FR-011 (SPEC v0.2 amendment): ONE retry from the interpreter with parse
 *  error context; a second failure is a hard fail. No unbounded loops.
 *  HumanQueryBackend is deterministic (it ignores ctx.parseError and yields
 *  the same frame — detected here as JSON identity → immediate hard fail);
 *  the context is wired for LLMBackend, which can actually react to it. */
async function realizeWithOneRetry(text, ctx, frame) {
  const first = realizeFrame(frame);
  if (first.ok || !first.output) return first; // no parse error to react to
  const retryCtx = Object.assign({}, ctx, {
    parseError: { output: first.output, error: first.error },
  });
  let res2;
  try {
    res2 = await human.interpret(text, retryCtx);
  } catch (e) {
    return { ok: false, error: `verify retry threw: ${e.message}`, output: first.output };
  }
  const frame2 = res2 && (res2.frame || res2.baseFrame);
  if (!frame2 || JSON.stringify(frame2) === JSON.stringify(frame)) {
    return first; // deterministic interpreter: same frame, no point re-realizing
  }
  const second = realizeFrame(frame2);
  if (second.ok) {
    process.stderr.write('jdice: verify retry succeeded after parse error (FR-011).\n');
    return second;
  }
  return { ok: false, error: `verify retry failed (FR-011): ${second.error}`, output: second.output || first.output };
}

function applyChoices(baseFrame, queries, answers) {
  // answers: array of option indexes (numbers) parallel to queries; undefined = unanswered
  let frame = baseFrame;
  queries.forEach((q, i) => {
    const a = answers[i];
    if (a === undefined || a === null) return;
    const opt = q.options && q.options[a];
    if (!opt) return;
    frame = deepMerge(frame, opt.framePatch);
  });
  return frame;
}

// ---- interactive mode ----

async function runInteractive(text, trust) {
  if (!human) {
    process.stderr.write(missingModule('./interpreters/human (src/interpreters/human.js)', humanR.error) + '\n');
    process.exitCode = 1;
    return;
  }
  const ctx = makeCtx('interactive', trust);
  const res = await interpretLine(text, ctx);

  if (res.status === 'out-of-scope') {
    process.stdout.write(`OUT OF SCOPE: ${res.reason}\n`);
    return;
  }
  if (res.status === 'error') {
    process.stderr.write(`jdice: ${res.error}\n`);
    process.exitCode = 1;
    return;
  }

  let frame = res.frame;
  const pending = [];

  if (res.status === 'queries') {
    pending.push(...(res.queries || []));
  }

  if (pending.length > 0 && trust) {
    // --trust: auto-commit the first option of every query (deterministic v0 default;
    // a profile-aware interpreter may use ctx.profile to choose instead).
    const answers = pending.map(() => 0);
    if (!frame) frame = res.baseFrame;
    frame = applyChoices(frame, pending, answers);
    pending.forEach((q, i) => {
      process.stderr.write(`[trust] auto-committed: ${q.question || q.id} -> ${q.options && q.options[0] ? q.options[0].label : '?'}\n`);
    });
  } else if (pending.length > 0) {
    if (!frame) frame = res.baseFrame;
    // print numbered queries, read answers from stdin
    process.stdout.write('The English underspecifies. Commit:\n');
    pending.forEach((q, i) => {
      process.stdout.write(`  ${i + 1}. ${q.question || q.id}\n`);
      (q.options || []).forEach((o, j) => {
        process.stdout.write(`     ${j + 1}) ${o.label}\n`);
      });
    });
    const answers = await readAnswers(pending.length);
    const unanswered = pending.filter((_, i) => answers[i] === undefined);
    frame = applyChoices(frame, pending, answers);
    if (unanswered.length > 0) {
      process.stderr.write(`jdice: ${unanswered.length} query(ies) left unanswered — treating as unresolved.\n`);
      logIfAvailable(buildRecord(text, { status: 'queries', queries: unanswered }));
      process.exitCode = 2;
      return;
    }
  }

  if (!frame) {
    process.stderr.write("jdice: interpreter returned no frame to realize.\n");
    process.exitCode = 1;
    return;
  }

  const done = await realizeWithOneRetry(text, ctx, frame);
  if (!done.ok) {
    if (done.output) {
      // generator produced a string but the gate rejected it — show both, fail hard
      process.stderr.write(`jdice: generated string failed parse: ${done.output}\n`);
    }
    process.stderr.write(`jdice: ${done.error}\n`);
    process.exitCode = 1;
    return;
  }

  process.stdout.write(`${done.output}\n`);
  process.stdout.write('parse: OK (camxes snada)\n');
  const logged = logIfAvailable(buildRecord(text, { status: 'committed', output_string: done.output }));
  if (!logged && commitlog === null) {
    process.stderr.write('jdice: note: src/commitlog.js not found — commitment not logged.\n');
  }
}

function readAnswers(n) {
  return new Promise((resolve) => {
    const answers = new Array(n).fill(undefined);
    if (process.stdin.isTTY === false && process.env.JDICE_NONINTERACTIVE === '1') {
      // piped stdin with no interactive intent: don't hang the pipe
      return resolve(answers);
    }
    const rl = readline.createInterface({ input: process.stdin, terminal: false });
    let i = 0;
    process.stdout.write(`answer 1-${n} (one number per line, empty = skip)> `);
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (trimmed !== '') {
        const num = Number(trimmed);
        if (Number.isInteger(num) && num >= 1) {
          answers[i] = num - 1; // applyChoices() ignores out-of-range picks
        } else {
          process.stderr.write(`jdice: '${trimmed}' is not a valid option number.\n`);
        }
      }
      i++;
      if (i >= n) {
        rl.close();
        return resolve(answers);
      }
      process.stdout.write(`answer ${i + 1}-${n}> `);
    });
    rl.on('close', () => resolve(answers));
    rl.on('error', () => resolve(answers));
  });
}

// ---- batch mode ----

async function runBatch(file, trust) {
  let lines;
  if (file) {
    lines = fs.readFileSync(file, 'utf8').split('\n');
  } else {
    lines = fs.readFileSync(0, 'utf8').split('\n'); // stdin
  }
  lines = lines.map((l) => l.trim()).filter((l) => l.length > 0);

  const ctx = makeCtx('batch', trust);
  const out = process.stdout; // JSONL only on stdout in batch mode
  const log = (rec) => out.write(JSON.stringify(rec) + '\n');

  for (const line of lines) {
    const res = await interpretLine(line, ctx);
    if (res.status === 'error') {
      log(buildRecord(line, { status: 'error', error: res.error }));
      continue;
    }
    if (res.status === 'out-of-scope') {
      log(buildRecord(line, { status: 'out-of-scope', reason: res.reason }));
      continue;
    }
    if (res.status === 'queries') {
      const queries = res.queries || [];
      if (trust) {
        let frame = res.frame || res.baseFrame;
        frame = applyChoices(frame, queries, queries.map(() => 0));
        const done = await realizeWithOneRetry(line, ctx, frame);
        if (done.ok) {
          log(buildRecord(line, { status: 'committed', output_string: done.output, auto_committed: true }));
          logIfAvailable(buildRecord(line, { status: 'committed', output_string: done.output, auto_committed: true }));
        } else {
          log(buildRecord(line, { status: 'error', error: done.error }));
        }
      } else {
        // no stdin questions in batch mode: unresolved queries are logged as status:'queries'
        const rec = buildRecord(line, { status: 'queries', queries });
        log(rec);
        logIfAvailable(rec);
      }
      continue;
    }
    // committed
    const done = await realizeWithOneRetry(line, ctx, res.frame);
    if (done.ok) {
      log(buildRecord(line, { status: 'committed', output_string: done.output }));
      logIfAvailable(buildRecord(line, { status: 'committed', output_string: done.output }));
    } else {
      log(buildRecord(line, { status: 'error', error: done.error }));
    }
  }
}

// ---- arg parsing ----

function usage() {
  process.stderr.write(
    'jdice v0.1 — Lojban commitment engine\n' +
    '  node src/cli.js "English sentence"     interactive translation (answers on stdin)\n' +
    '  node src/cli.js --batch [file]         JSONL results on stdout (reads stdin if no file)\n' +
    '  node src/cli.js --trust ...            auto-commit learned defaults, no asking\n'
  );
}

async function main() {
  const argv = process.argv.slice(2);
  let batch = false;
  let trust = false;
  const positional = [];
  for (const a of argv) {
    if (a === '--batch') batch = true;
    else if (a === '--trust') trust = true;
    else if (a === '--help' || a === '-h') {
      usage();
      return;
    } else positional.push(a);
  }

  if (batch) {
    await runBatch(positional[0] || null, trust);
    return;
  }

  const text = positional.join(' ');
  if (!text) {
    usage();
    process.exitCode = 1;
    return;
  }
  await runInteractive(text, trust);
}

main().catch((e) => {
  process.stderr.write(`jdice: fatal: ${e.stack || e.message}\n`);
  process.exit(1);
});
