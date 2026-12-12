#!/usr/bin/env node
// Validates the 60-utterance test set: coverage, speaker spread, prompt/expected consistency,
// and that every recording marked recorded/annotated/verified actually exists on disk.
//
// Usage: npm run testset:validate
// Exit code 1 on any error, 0 with warnings only.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROMPTS = JSON.parse(readFileSync(join(HERE, 'prompts.json'), 'utf8'));
const MANIFEST = join(HERE, 'manifest.csv');
const RECORDINGS = join(HERE, 'recordings');

const errors = [];
const warnings = [];
const fail = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

// --- tiny CSV parser (handles quotes, commas, CRLF) -------------------------
function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

if (!existsSync(MANIFEST)) {
  console.error('✗ testset/manifest.csv missing. Regenerate with: node testset/build-manifest.mjs');
  process.exit(1);
}

const rows = parseCSV(readFileSync(MANIFEST, 'utf8'));
const header = rows.shift();
const col = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
const need = ['id', 'lang', 'noise', 'speaker', 'prompt_id', 'flow', 'expected_intent',
  'expected_customer', 'expected_amount', 'file', 'status'];
for (const c of need) if (!(c in col)) fail(`manifest.csv missing column "${c}"`);
if (errors.length) {
  console.error('✗ manifest.csv is not usable:');
  errors.forEach((e) => console.error('  · ' + e));
  process.exit(1);
}

const records = rows.map((r) => Object.fromEntries(Object.keys(col).map((k) => [k, (r[col[k]] ?? '').trim()])));

const promptsById = new Map(PROMPTS.prompts.map((p) => [p.id, p]));
const LANGS = PROMPTS.languages;
const NOISE = PROMPTS.noise;
const VALID_STATUS = ['todo', 'recorded', 'annotated', 'verified'];
const EXPECTED_PER_LANG = promptsById.size;

// --- count checks -----------------------------------------------------------
if (records.length !== LANGS.length * EXPECTED_PER_LANG) {
  fail(`expected ${LANGS.length * EXPECTED_PER_LANG} rows (${LANGS.length} langs × ${EXPECTED_PER_LANG} prompts), found ${records.length}`);
}

const ids = new Set();
for (const r of records) {
  const where = r.id || '(no id)';
  if (ids.has(r.id)) fail(`duplicate id ${where}`);
  ids.add(r.id);
  if (!LANGS.includes(r.lang)) fail(`${where}: bad lang "${r.lang}"`);
  if (!NOISE.includes(r.noise)) fail(`${where}: bad noise "${r.noise}"`);
  if (!VALID_STATUS.includes(r.status)) fail(`${where}: bad status "${r.status}"`);
  if (!promptsById.has(r.prompt_id)) { fail(`${where}: unknown prompt_id "${r.prompt_id}"`); continue; }

  // id convention: <lang>-<prompt>-<noise>-<speaker>
  const expectId = `${r.lang}-${r.prompt_id}-${r.noise}-${r.speaker}`;
  if (r.id !== expectId) warn(`${where}: id does not follow <lang>-<prompt>-<noise>-<speaker> (expected ${expectId})`);

  // expected fields must mirror prompts.json (single source of truth)
  const p = promptsById.get(r.prompt_id);
  const e = p.expect;
  if (r.flow !== p.flow) fail(`${where}: flow "${r.flow}" ≠ prompts.json "${p.flow}"`);
  if (r.expected_intent !== e.intent) fail(`${where}: expected_intent "${r.expected_intent}" ≠ "${e.intent}"`);
  if ((r.expected_customer || '') !== (e.customer ?? '')) fail(`${where}: expected_customer "${r.expected_customer}" ≠ "${e.customer ?? ''}"`);
  if ((r.expected_amount || '') !== (e.amount == null ? '' : String(e.amount))) fail(`${where}: expected_amount "${r.expected_amount}" ≠ "${e.amount ?? ''}"`);

  if (r.status !== 'todo') {
    const f = join(HERE, r.file);
    if (!r.file) fail(`${where}: status ${r.status} but no file`);
    else if (!existsSync(f)) fail(`${where}: file missing ${r.file}`);
    if (r.status !== 'recorded' && !(r.correct_intent && r.correct_customer)) {
      warn(`${where}: ${r.status} without correct_intent/correct_customer`);
    }
  }
  if (r.status === 'verified' && !r.verified_by) warn(`${where}: verified without verified_by`);
}

// --- coverage ---------------------------------------------------------------
for (const lang of LANGS) {
  const mine = records.filter((r) => r.lang === lang);
  if (mine.length !== EXPECTED_PER_LANG) fail(`${lang}: ${mine.length} rows, expected ${EXPECTED_PER_LANG}`);
  const speakers = new Set(mine.map((r) => r.speaker));
  if (speakers.size < 2) fail(`${lang}: needs ≥2 speakers, has ${speakers.size}`);
  for (const n of NOISE) {
    const c = mine.filter((r) => r.noise === n).length;
    const want = EXPECTED_PER_LANG / NOISE.length;
    if (c !== want) fail(`${lang}/${n}: ${c} rows, expected ${want}`);
  }
  const pids = new Set(mine.map((r) => r.prompt_id));
  for (const p of promptsById.keys()) if (!pids.has(p)) fail(`${lang}: missing prompt ${p}`);
}
const allSpeakers = new Set(records.map((r) => r.speaker));
if (allSpeakers.size < 3) fail(`needs ≥3 speakers overall, has ${allSpeakers.size}`);

// --- fleet reporting --------------------------------------------------------
const byStatus = Object.fromEntries(VALID_STATUS.map((s) => [s, records.filter((r) => r.status === s).length]));
const done = byStatus.annotated + byStatus.verified;

function exit(code) {
  const line = '─'.repeat(56);
  console.log(`\n${line}\nTest set: ${records.length} utterances · langs ${LANGS.join(', ')} · noise ${NOISE.join(', ')} · speakers ${[...allSpeakers].sort().join(', ')}`);
  console.log(`Status: ${VALID_STATUS.map((s) => `${s} ${byStatus[s] ?? 0}`).join(' · ')}`);
  if (existsSync(RECORDINGS)) {
    const wavs = readdirSync(RECORDINGS).filter((f) => /\.(wav|m4a|mp3|flac|ogg)$/i.test(f)).length;
    console.log(`Audio files on disk: ${wavs}`);
  }
  if (warnings.length) { console.log(`\n⚠ ${warnings.length} warning(s):`); warnings.forEach((w) => console.log('  · ' + w)); }
  if (errors.length) { console.log(`\n✗ ${errors.length} error(s):`); errors.forEach((e) => console.log('  · ' + e)); console.log(line); process.exit(1); }
  console.log(`\n✓ Manifest valid. ${done}/${records.length} annotated.${done < records.length ? ' Recording is still outstanding.' : ''}`);
  console.log(line + '\n');
  process.exit(0);
}

exit();
