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
