#!/usr/bin/env node
// Generates testset/manifest.csv from prompts.json.
// 3 languages × 20 prompts = 60 rows. Noise bed changes every 5 prompts, speaker rotates.
// Safe to re-run: if manifest.csv exists it is NOT overwritten unless --force is passed,
// because it will contain hand-entered annotations.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'manifest.csv');
const force = process.argv.includes('--force');

if (existsSync(OUT) && !force) {
  console.log('manifest.csv already exists — leaving it alone (use --force to regenerate, this drops annotations).');
  process.exit(0);
}

const P = JSON.parse(readFileSync(join(HERE, 'prompts.json'), 'utf8'));
const COLS = ['id', 'lang', 'noise', 'speaker', 'prompt_id', 'flow', 'spec',
  'expected_intent', 'expected_customer', 'expected_amount', 'expected_note',
  'file', 'status', 'asr_engine', 'asr_text',
  'correct_intent', 'correct_customer', 'correct_amount', 'notes', 'captured_on', 'verified_by'];

const q = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

const lines = [COLS.join(',')];
for (const lang of P.languages) {
  P.prompts.forEach((p, i) => {
    const noise = P.noise[Math.floor(i / 5) % P.noise.length];
    const speaker = P.speakers[(i + P.languages.indexOf(lang)) % P.speakers.length];
    const id = `${lang}-${p.id}-${noise}-${speaker}`;
    lines.push([
      id, lang, noise, speaker, p.id, p.flow, p.spec,
      p.expect.intent, p.expect.customer ?? '', p.expect.amount ?? '', p.expect.note ?? '',
      `recordings/${id}.wav`, 'todo', '', '', '', '', '', '', '', '',
    ].map(q).join(','));
  });
}

mkdirSync(join(HERE, 'recordings'), { recursive: true });
writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`wrote ${OUT} — ${lines.length - 1} rows`);
