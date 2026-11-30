import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflow, recoveryPct, upiLink } from '../src/lib/analytics.js';
import { seedState, summary } from '../src/lib/ledger.js';

test('cashflow buckets cover the range and conserve totals', () => {
  const s = seedState();
  const d = cashflow(s, 30);
  assert.equal(d.length, 30);
  assert.equal(d.reduce((n, b) => n + b.given, 0), summary(s).given);
});
test('recovery percent is bounded', () => { assert.equal(recoveryPct({ given: 0, received: 5 }), 0); assert.ok(recoveryPct(summary(seedState())) <= 100); });
test('upi link has required params', () => {
  const l = upiLink({ upi: 'a@upi', shop: 'My Shop', amount: 340.4 });
  assert.match(l, /^upi:\/\/pay\?pa=a%40upi&pn=My\+Shop&am=340&cu=INR/);
});

import { overdueList } from '../src/lib/analytics.js';
test('overdue list only has people who owe, oldest first', () => {
  const s = seedState();
  const l = overdueList(s);
  assert.ok(l.length > 0 && l.every((r) => r.balance > 0));
  for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].days >= l[i].days);
  assert.equal(l.reduce((n, r) => n + r.balance, 0), summary(s).outstanding);
});

import { cleanPhone, waLink, statementText } from '../src/lib/analytics.js';
test('phone cleaning and wa link', () => {
  assert.equal(cleanPhone('98765 43210'), '919876543210');
  assert.equal(cleanPhone('123'), '');
  assert.ok(waLink('hi', '9876543210').startsWith('https://wa.me/919876543210?text='));
  assert.match(statementText({ name: 'Ramesh', entries: [], balance: 340, shop: 'S' }), /Total baaki: ₹340/);
});

import { encodeShare, decodeShare } from '../src/lib/analytics.js';
test('share link round-trips (incl. unicode) and rejects junk', () => {
  const h = '#share=' + encodeShare({ shop: 'चाय Store', upi: 'a@upi', name: 'Ramesh', balance: 340, entries: [{ date: '01/01/2026', type: 'udhaar', amount: 340, note: 'Atta, tel ₹' }] });
  const d = decodeShare(h);
  assert.equal(d.shop, 'चाय Store'); assert.equal(d.balance, 340); assert.equal(d.entries[0].type, 'udhaar');
  assert.equal(decodeShare('#share=%%%'), null); assert.equal(decodeShare(''), null);
});
