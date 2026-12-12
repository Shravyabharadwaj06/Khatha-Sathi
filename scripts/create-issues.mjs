#!/usr/bin/env node
// Creates the 15-phase label + issue board from scripts/issues.json.
// Idempotent: existing labels and issues (matched by exact title) are skipped.
//
//   node scripts/create-issues.mjs --dry-run   # show what would happen
//   node scripts/create-issues.mjs             # apply (needs `gh auth login`)

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = process.env.REPO || 'Shravyabharadwaj06/Khatha-Sathi';
const dry = process.argv.includes('--dry-run');
const data = JSON.parse(readFileSync(join(HERE, 'issues.json'), 'utf8'));

const run = (args, input) => {
  if (dry) { console.log('  gh ' + args.join(' ')); return ''; }
  return execFileSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
};

const labelNames = new Set(data.labels.map((l) => l.name));

console.log(`Board target: ${REPO}${dry ? '  (dry run)' : ''}\n`);

// 1. labels
let created = 0;
for (const l of data.labels) {
  const args = ['label', 'create', l.name, '--repo', REPO, '--color', l.color, '--description', l.description];
  try {
    run(args);
    console.log(`✓ label ${l.name}`);
    created++;
  } catch (e) {
    console.log(`· label ${l.name} already exists`);
  }
}

// 2. issues
const existing = dry ? new Set() : new Set(
  JSON.parse(execFileSync('gh', ['issue', 'list', '--repo', REPO, '--state', 'all',
    '--limit', '200', '--json', 'title'], { encoding: 'utf8' })).map((i) => i.title)
);

const dir = mkdtempSync(join(tmpdir(), 'ks-'));
let made = 0;
data.issues.forEach((issue, i) => {
  if (existing.has(issue.title)) { console.log(`· #${i + 1} already exists: ${issue.title.slice(0, 60)}…`); return; }
  const missing = issue.labels.filter((l) => !labelNames.has(l));
  if (missing.length) console.warn(`  ! unknown labels on #${i + 1}: ${missing.join(', ')}`);
  const bodyFile = join(dir, `issue-${i + 1}.md`);
  writeFileSync(bodyFile, issue.body);
  const args = ['issue', 'create', '--repo', REPO, '--title', issue.title, '--body-file', bodyFile,
    ...issue.labels.flatMap((l) => ['--label', l])];
  try {
    const out = run(args);
    console.log(`✓ #${i + 1} ${issue.title.slice(0, 60)}… ${out.trim()}`);
    made++;
  } catch (e) {
    console.error(`✗ #${i + 1} failed: ${String(e.stderr || e.message).slice(0, 300)}`);
  }
});

console.log(`\n${dry ? 'Would create' : 'Created'} ${made} issue(s), ${created} label(s).`);
if (!dry) console.log(`https://github.com/${REPO}/issues`);
