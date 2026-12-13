// Phase 10 — bahi import: OCR/paste text → proposed entries → check → match.
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseBahiLine, parseBahiText, matchProposed, checkBahiEntries } from '../src/app/lib/bahi.js';

test('bahi: parses a simple credit line with name and amount', () => {
  const row = parseBahiLine('Ramesh 340 udhaar');
  assert.ok(row);
  assert.equal(row.amount, 340);
  assert.equal(row.type, 'credit');
  assert.match(row.customerName, /Ramesh/);
});

test('bahi: parses payment direction from diye', () => {
  const row = parseBahiLine('Lakshmi 200 diye');
  assert.ok(row);
  assert.equal(row.type, 'payment');
  assert.equal(row.amount, 200);
});

test('bahi: write-off hint', () => {
  const row = parseBahiLine('Sunil 150 maaf');
  assert.ok(row);
  assert.equal(row.type, 'writeoff');
});

test('bahi: Indian-format amount with comma', () => {
  const row = parseBahiLine('Ramesh 1,200 udhaar');
  assert.ok(row);
  assert.equal(row.amount, 1200);
});

test('bahi: drops unusable lines', () => {
  assert.equal(parseBahiLine(''), null);
  assert.equal(parseBahiLine('no amount here'), null);
  assert.equal(parseBahiLine('abc 0 udhaar'), null);
});

test('bahi: parseBahiText skips bad lines and returns valid ones', () => {
  const text = 'Ramesh 340 udhaar\n\nrandom text\nLakshmi 200 diye\nbad line';
  const entries = parseBahiText(text);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].customerName.toLowerCase().includes('ramesh'), true);
  assert.equal(entries[1].amount, 200);
});

test('bahi: matchProposed resolves known customers by name', () => {
  const customers = [{ id: 'c1', name: 'Ramesh' }, { id: 'c2', name: 'Lakshmi', aliases: ['Lakshmi Devi'] }];
  const entry = parseBahiLine('Ramesh 340 udhaar');
  const matched = matchProposed(entry, customers);
  assert.equal(matched.customerId, 'c1');
  assert.equal(matched.matched, true);

  const entry2 = parseBahiLine('Lakshmi Devi 200 diye');
  const matched2 = matchProposed(entry2, customers);
  assert.equal(matched2.customerId, 'c2');
});

test('bahi: matchProposed leaves unknown names unmatched', () => {
  const entry = parseBahiLine('Unknown 500 udhaar');
  const matched = matchProposed(entry, [{ id: 'c1', name: 'Ramesh' }]);
  assert.equal(matched.customerId, null);
  assert.equal(matched.matched, false);
});

test('bahi: checkBahiEntries flags bad entries', () => {
  const entries = [
    { customerName: 'Ramesh', amount: 340, type: 'credit' },
    { customerName: '', amount: 100, type: 'credit' },
    { customerName: 'Lakshmi', amount: 0, type: 'credit' }
  ];
  const checked = checkBahiEntries(entries);
  assert.equal(checked[0].ok, true);
  assert.equal(checked[1].ok, false);
  assert.equal(checked[1].reason, 'no-name');
  assert.equal(checked[2].ok, false);
  assert.equal(checked[2].reason, 'no-amount');
});
