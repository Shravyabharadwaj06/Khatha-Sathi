// Collections engine: promise parsing, due/broken status and fulfillment tracking.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createLedger } from '../src/ledger/api.js';
import {
  annotatePromises,
  buildCollectionPlan,
  parsePromiseCommand,
  parsePromiseDate
} from '../src/app/lib/collections.js';

const T0 = Date.UTC(2026, 11, 12, 5, 0, 0);
const DAY = 86_400_000;
const CUSTOMERS = [
  { id: 'c_ramesh', name: 'Ramesh', aliases: ['Ramu'] },
  { id: 'c_lakshmi', name: 'Lakshmi', aliases: [] }
];

function setup() {
  const ledger = createLedger({ now: () => T0 });
  ledger.addCustomer({ id: 'c_ramesh', name: 'Ramesh', aliases: ['Ramu'] });
  ledger.addCustomer({ id: 'c_lakshmi', name: 'Lakshmi' });
  const ramesh = ledger.append('credit', { customerId: 'c_ramesh', amount: 500 });
  const lakshmi = ledger.append('credit', { customerId: 'c_lakshmi', amount: 300 });
  return { ledger, ramesh, lakshmi };
}

test('promise parser understands Hindi and Kannada dates and digits', () => {
  assert.equal(parsePromiseDate('kal', T0), new Date(2026, 11, 13).getTime());
  assert.equal(parsePromiseDate('कल', T0), new Date(2026, 11, 13).getTime());
  assert.equal(parsePromiseDate('15 दिसंबर 2026', T0), new Date(2026, 11, 15).getTime());
  assert.equal(parsePromiseDate('in 3 days', T0), new Date(2026, 11, 15).getTime());
});

test('promise command extracts customer, amount and due date', () => {
  const parsed = parsePromiseCommand('Ramesh kal ₹५०० dunga', CUSTOMERS, { now: T0 });
  assert.equal(parsed.customerId, 'c_ramesh');
  assert.equal(parsed.amount, 500);
  assert.equal(parsed.dueAt, new Date(2026, 11, 13).getTime());

  const alias = parsePromiseCommand('Ramu tomorrow payment dunga', CUSTOMERS, { now: T0 });
  assert.equal(alias.customerId, 'c_ramesh');
  assert.equal(alias.amount, null);
});

test('non-promise ordinary payment is not captured by collection parser', () => {
  assert.equal(parsePromiseCommand('Ramesh kal 500 diye', CUSTOMERS, { now: T0 }), null);
  assert.equal(parsePromiseCommand('Ramesh 500 udhaar', CUSTOMERS, { now: T0 }), null);
});

test('promise becomes due on the due date and broken after it passes', () => {
  const { ledger } = setup();
  ledger.append('promise', { customerId: 'c_ramesh', amount: 200, dueAt: parsePromiseDate('kal', T0) });
  const due = annotatePromises(ledger.getEvents(), parsePromiseDate('kal', T0));
  assert.equal(due[0].status, 'due');
  const broken = annotatePromises(ledger.getEvents(), parsePromiseDate('kal', T0) + 2 * DAY);
  assert.equal(broken[0].status, 'broken');
  assert.equal(broken[0].remaining, 200);
});

test('a later payment fulfils the oldest promise first', () => {
  const { ledger } = setup();
  ledger.append('promise', { customerId: 'c_ramesh', amount: 100, dueAt: T0 + DAY });
  ledger.append('promise', { customerId: 'c_ramesh', amount: 50, dueAt: T0 + 2 * DAY });
  ledger.append('payment', { customerId: 'c_ramesh', amount: 120 }, { at: T0 + DAY });
  const promises = annotatePromises(ledger.getEvents(), T0 + DAY);
  assert.equal(promises[0].paid, 100);
  assert.equal(promises[0].status, 'fulfilled');
  assert.equal(promises[1].paid, 20);
  assert.equal(promises[1].remaining, 30);
});

test('undone payment does not fulfil a promise; a corrected amount does', () => {
  const { ledger } = setup();
  const dueAt = parsePromiseDate('kal', T0);
  ledger.append('promise', { customerId: 'c_ramesh', amount: 100, dueAt });
  const payment = ledger.append('payment', { customerId: 'c_ramesh', amount: 80 }, { at: T0 + 1 });
  ledger.append('undo', { targetId: payment.id, reason: 'wrong entry' }, { at: T0 + 2 });
  assert.equal(annotatePromises(ledger.getEvents(), dueAt)[0].status, 'due');

  const fair = setup();
  fair.ledger.append('promise', { customerId: 'c_ramesh', amount: 100, dueAt: parsePromiseDate('kal', T0) });
  const p = fair.ledger.append('payment', { customerId: 'c_ramesh', amount: 80 }, { at: T0 + 1 });
  fair.ledger.append('correction', { targetId: p.id, patch: { amount: 100 }, reason: 'Actually 100' }, { at: T0 + 2 });
  assert.equal(annotatePromises(fair.ledger.getEvents(), parsePromiseDate('kal', T0))[0].status, 'fulfilled');
});

test('collection plan exposes due, broken and fulfilled state', () => {
  const { ledger } = setup();
  ledger.append('promise', { customerId: 'c_ramesh', amount: 200, dueAt: parsePromiseDate('tomorrow', T0) });
  const stats = buildCollectionPlan({
    customers: [
      { id: 'c_ramesh', name: 'Ramesh', aliases: [], balance: 500 },
      { id: 'c_lakshmi', name: 'Lakshmi', aliases: [], balance: 300 }
    ],
    balances: ledger.getBalances(),
    events: ledger.getEvents(),
    now: T0
  });
  assert.equal(stats.length, 1);
  assert.equal(stats[0].status, 'promised');
  assert.equal(stats[0].balance, 500);
  assert.equal(stats[0].keptCount, 0);

  const broken = buildCollectionPlan({
    customers: [{ id: 'c_ramesh', name: 'Ramesh', aliases: [], balance: 500 }],
    balances: ledger.getBalances(),
    events: ledger.getEvents(),
    now: parsePromiseDate('tomorrow', T0) + DAY
  });
  assert.equal(broken[0].status, 'broken');
  assert.equal(broken[0].overdueDays, 1);
});
