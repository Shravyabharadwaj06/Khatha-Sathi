#!/usr/bin/env node
// Quick sanity check of the hand-rolled SHA-256 against node:crypto.
import { createHash, randomBytes } from 'node:crypto';
import { sha256 } from '../src/ledger/sha256.js';

const cases = ['', 'abc', 'Ramesh ka 340 udhaar', 'रमेश का ₹340 उधार', 'ರಮೇಶನಿಗೆ ೩೪೦', 'x'.repeat(1000), '🙂'];
let bad = 0;
for (const c of cases) {
  const mine = sha256(c);
  const node = createHash('sha256').update(c, 'utf8').digest('hex');
  if (mine !== node) { bad++; console.log('MISMATCH', JSON.stringify(c.slice(0, 20)), mine, node); }
}
for (let i = 0; i < 200; i++) {
  const s = randomBytes(i % 97).toString('base64') + i;
  if (sha256(s) !== createHash('sha256').update(s, 'utf8').digest('hex')) { bad++; console.log('MISMATCH random', i); }
}
console.log(bad ? `✗ ${bad} mismatches` : '✓ sha256 matches node:crypto on 207 inputs');
process.exit(bad ? 1 : 0);
