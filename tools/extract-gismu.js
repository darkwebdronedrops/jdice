#!/usr/bin/env node
'use strict';
/**
 * tools/extract-gismu.js — one-time extractor of the gismu place-structure table.
 *
 * Source: the jbovlaste English dump bundled inside node_modules/lojban/
 *   (assets/dumps/en.xml — the same file dist/assets/dumps/en.json is built from,
 *    but the XML preserves MULTIPLE <rafsi> elements per valsi, the JSON does not).
 *
 * Output: data/gismu.json per docs/MODULE-CONTRACT.md:
 *   [{ "word": "klama",
 *      "args": ["x1 comes/goes to destination x2 from origin x3 via route x4 using means/vehicle x5."],
 *      "places": 5,
 *      "rafsi": ["kla", "klam"] }]
 *
 * Determinism: output is sorted by word; rafsi are in jbovlaste document order with
 * the de-facto standard 4-letter rafsi appended last (mirrors lojban.rafsi():
 * rafsi = recorded rafsi + word[0:4] for all gismu except the brodV series).
 *
 * Placeholders in definitions are normalized: $x_{1}$ / $x_1$  ->  x1
 * HTML entities are decoded (&apos; etc.).
 *
 * Run: node tools/extract-gismu.js
 */
const fs = require('fs');
const path = require('path');

const PROJECT_ROOT = path.join(__dirname, '..');
const XML_PATH = path.join(PROJECT_ROOT, 'node_modules', 'lojban', 'assets', 'dumps', 'en.xml');
const OUT_PATH = path.join(PROJECT_ROOT, 'data', 'gismu.json');

// ---------- tiny entity/placeholder helpers (no XML lib needed — structure is regular) ----------

function decodeEntities(s) {
  return s
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

// $x_{12}$ or $x_12$  ->  x12 ; anything else left alone.
function normalizePlaceholders(s) {
  return s.replace(/\$x_\{(\d+)\}\$/g, 'x$1').replace(/\$x_(\d+)\$/g, 'x$1');
}

function countPlaces(def) {
  let max = 0;
  const re = /x(\d+)/g;
  let m;
  while ((m = re.exec(def)) !== null) {
    const n = Number(m[1]);
    if (n > max) max = n;
  }
  return max;
}

// ---------- main ----------

function main() {
  if (!fs.existsSync(XML_PATH)) {
    console.error(`extract-gismu: bundled dump not found at ${XML_PATH}`);
    process.exit(1);
  }
  const xml = fs.readFileSync(XML_PATH, 'utf8');

  const blocks = [...xml.matchAll(/<valsi\s+[^>]*?type="gismu"[^>]*>([\s\S]*?)<\/valsi>/g)];
  if (blocks.length === 0) {
    console.error('extract-gismu: no gismu valsi found — dump layout changed?');
    process.exit(1);
  }

  const records = [];
  for (const m of blocks) {
    const openTag = m[0].slice(0, m[0].indexOf('>'));
    const wordM = openTag.match(/word="([^"]+)"/);
    if (!wordM) continue;
    const word = decodeEntities(wordM[1]);
    const body = m[1];

    const defM = body.match(/<definition>([\s\S]*?)<\/definition>/);
    const definition = defM ? decodeEntities(normalizePlaceholders(defM[1].trim())) : '';
    const places = countPlaces(definition);

    const rafsi = [];
    for (const rm of body.matchAll(/<rafsi>([^<]*)<\/rafsi>/g)) {
      const r = decodeEntities(rm[1].trim());
      if (r && !rafsi.includes(r)) rafsi.push(r);
    }
    // de-facto standard: any gismu may rafsi-ize its first 4 letters
    // (lojban.rafsi() convention; brodV pro-bridi are the documented exception).
    if (!/^brod[auie]$/.test(word)) {
      const long = word.substring(0, 4);
      if (!rafsi.includes(long)) rafsi.push(long);
    }

    records.push({ word, args: [definition], places, rafsi });
  }

  records.sort((a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(records, null, 2) + '\n', 'utf8');

  const zero = records.filter((r) => r.places === 0).length;
  console.log(`extract-gismu: wrote ${records.length} gismu -> ${path.relative(PROJECT_ROOT, OUT_PATH)}`);
  console.log(`extract-gismu: ${zero} entries with no x1..xN in definition (place structure open/undefined)`);
}

main();
