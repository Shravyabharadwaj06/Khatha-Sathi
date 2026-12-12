// Property tests: invariants that must hold for *any* sequence of events, not just the examples.
// Deterministic PRNG (mulberry32) → same runs every time, no test flakiness, no dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

import { sha256 } from '../src/ledger/sha256.js';
import { verifyChain, chainDigest } from '../src/ledger/chain.js';
import { createLedger } from '../src/ledger/api.js';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1, 4, 0, 0);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CUSTOMERS = Array.from({ length: 4 }, (_, i) => ({
  id: `c_${i}`,
  name: `Customer ${i}`,
  aliases: [`customer ${i}`]
}));

const clone = (v) => JSON.parse(JSON.stringify(v));

const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);

/** Random, *valid* event sequence. Keeps the reference sets the engine needs. */
function randomRun(rand, { ops = 30 } = {}) {
  const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
  let targetable = [];   // event ids that can still be corrected
  const live = new Set();  // event ids that can still be undone
  let at = T0;

  for (let i = 0; i < ops; i++) {
    at += 1 + Math.floor(rand() * 3 * DAY);
    const who = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id;
    const amount = 1 + Math.floor(rand() * 2000);
    const r = rand();

    if (r < 0.62 || targetable.length === 0) {
      const ev = l.append('credit', { customerId: who, amount }, { at });
      targetable.push(ev.id);
      live.add(ev.id);
    } else if (r < 0.82) {
      l.append('payment', { customerId: who, amount }, { at });
    } else if (r < 0.88) {
      l.append('writeoff', { customerId: who, amount, reason: 'property test write-off' }, { at });
    } else if (r < 0.95) {
      const id = targetable[Math.floor(rand() * targetable.length)];
      targetable = targetable.filter((x) => x !== id);
      live.delete(id);
      l.append('correction', {
        targetId: id,
        patch: rand() < 0.5 ? { amount: 1 + Math.floor(rand() * 2000) } : { customerId: CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id },
        reason: 'property test correction'
      }, { at });
    } else {
      const ids = [...live];
      if (!ids.length) continue;
      const id = ids[Math.floor(rand() * ids.length)];
      live.delete(id);
      targetable = targetable.filter((x) => x !== id);
      l.append('undo', { targetId: id, reason: 'property test undo' }, { at });
    }

    // Invariants after every single append.
    assert.equal(l.verify().ok, true, `chain must stay valid after op ${i}`);
    const asOf = at + DAY;
    const rows = l.getBalances({ asOf });
    const totals = l.getTotals({ asOf });
    assert.equal(sum(rows, (x) => x.balance), totals.net, 'sum of balances = net total');
    assert.equal(l.getAgeing({ asOf }).total, totals.outstanding, 'ageing buckets sum to outstanding');
    for (const row of rows) {
      assert.equal(row.balance, row.given - row.paid - row.writtenOff, `${row.customerId}: balance = given - paid - written off`);
      assert.ok(row.balance >= -row.advance, 'advance never exceeds a negative balance');
    }
    const log = l._log();
    for (let k = 1; k < log.length; k++) {
      assert.equal(log[k].prev, log[k - 1].hash, 'prev always points at the previous hash');
      assert.equal(log[k].seq, log[k - 1].seq + 1, 'sequence is contiguous');
    }
  }
  return l;
}

test('property: any random event sequence keeps every invariant', () => {
  const rand = mulberry32(0xc0ffee);
  for (let run = 0; run < 120; run++) {
    randomRun(rand, { ops: 4 + Math.floor(rand() * 30) });
  }
});

test('property: balance always equals the signed sum of effective events', () => {
  const rand = mulberry32(0xbeef);
  for (let run = 0; run < 80; run++) {
    const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
    let at = T0;
    const events = [];
    const n = 1 + Math.floor(rand() * 20);
    for (let i = 0; i < n; i++) {
      at += 1;
      const who = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id;
      const amount = 1 + Math.floor(rand() * 500);
      const type = rand() < 0.7 ? 'credit' : 'payment';
      events.push({ type, who, amount });
      l.append(type, { customerId: who, amount }, { at });
    }
    const direct = sum(l._log(), (e) => (e.type === 'credit' ? e.data.amount : -e.data.amount));
    assert.equal(sum(l.getBalances({ asOf: at }), (r) => r.balance), direct);
    assert.equal(sum(events, (e) => (e.type === 'credit' ? e.amount : -e.amount)), direct);
  }
});

test('property: undo restores the exact previous state', () => {
  const rand = mulberry32(0xdead);
  for (let run = 0; run < 120; run++) {
    const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
    let at = T0;
    const before = 10 + Math.floor(rand() * 15);
    for (let i = 0; i < before; i++) {
      at += 1 + Math.floor(rand() * DAY);
      const who = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id;
      const amount = 1 + Math.floor(rand() * 1000);
      if (rand() < 0.7) l.append('credit', { customerId: who, amount }, { at });
      else l.append('payment', { customerId: who, amount }, { at });
    }

    const asOf = at + DAY;
    const snapshot = clone(l.getBalances({ asOf }));
    const totalsBefore = clone(l.getTotals({ asOf }));

    at += 1;
    const who = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id;
    const extra = l.append('credit', { customerId: who, amount: 137 }, { at });
    const bumped = l.getBalances({ asOf: at + DAY });
    assert.equal(bumped.find((r) => r.customerId === who).balance, (snapshot.find((r) => r.customerId === who)?.balance || 0) + 137);

    at += 1;
    l.append('undo', { targetId: extra.id, reason: 'duplicate' }, { at });
    assert.deepEqual(clone(l.getBalances({ asOf })), snapshot, 'undo of the new credit restores balances, lots and ageing');
    assert.deepEqual(clone(l.getTotals({ asOf })), totalsBefore, 'totals are restored exactly');
    assert.equal(l.verify().ok, true);
  }
});

test('property: correction never changes any earlier event', () => {
  const rand = mulberry32(0x1234abcd);
  for (let run = 0; run < 80; run++) {
    const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
    let at = T0;
    const credits = [];
    for (let i = 0; i < 5 + Math.floor(rand() * 10); i++) {
      at += 1;
      const who = CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id;
      const ev = l.append('credit', { customerId: who, amount: 1 + Math.floor(rand() * 900) }, { at });
      credits.push(ev);
    }

    const before = clone(l._log());
    const beforeDigest = chainDigest(before);
    const target = credits[Math.floor(rand() * credits.length)];
    const nextAmount = 1 + Math.floor(rand() * 900);
    l.append('correction', { targetId: target.id, patch: { amount: nextAmount }, reason: 'property correction' }, { at: at + 1 });

    const after = l._log();
    assert.deepEqual(clone(after.slice(0, before.length)), before, 'every original event is byte-identical');
    assert.equal(chainDigest(after.slice(0, before.length)), beforeDigest, 'the original chain prefix is untouched');
    assert.equal(after.length, before.length + 1, 'a correction adds exactly one event');
    assert.equal(l.getEvent(target.id).hash, target.hash, 'the target hash is unchanged');
    assert.equal(l.getAuditTrail(target.id).corrections.length, 1);
    assert.equal(l.verify().ok, true);
  }
});

test('property: a single random edit anywhere always breaks the chain', () => {
  const rand = mulberry32(0x5eed);
  const FIELD_MUTATORS = [
    (ev) => { ev.data.amount = (ev.data.amount || 1) + 1; },
    (ev) => { ev.data.customerId = 'c_999'; },
    (ev) => { ev.at = ev.at + 1; },
    (ev) => { ev.actor = 'mallory'; },
    (ev) => { ev.seq = ev.seq + 1; },
    (ev) => { ev.prev = ev.prev === 'a'.repeat(64) ? 'b'.repeat(64) : 'a'.repeat(64); },
    (ev) => { ev.hash = ev.hash === 'a'.repeat(64) ? 'b'.repeat(64) : 'a'.repeat(64); },
    (ev) => { ev.id = 'evt_tampered'; },
    (ev) => { ev.type = ev.type === 'credit' ? 'payment' : 'credit'; },
    (ev) => { ev.data.reason = 'rewritten history'; }
  ];

  for (let run = 0; run < 100; run++) {
    const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
    let at = T0;
    for (let i = 0; i < 10; i++) {
      at += 1;
      const type = rand() < 0.7 ? 'credit' : 'payment';
      const data = { customerId: CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)].id, amount: 1 + Math.floor(rand() * 500) };
      if (type === 'writeoff') data.reason = 'x';
      l.append(type, data, { at });
    }

    const evs = clone(l._log());
    const idx = Math.floor(rand() * evs.length);
    const mutator = FIELD_MUTATORS[Math.floor(rand() * FIELD_MUTATORS.length)];
    mutator(evs[idx]);

    const res = verifyChain(evs);
    assert.equal(res.ok, false, `edit at index ${idx} must be detected`);
    assert.ok(res.checked <= idx, 'verification stops at or before the edited event');
  }
});

test('property: any random deleted or duplicated event breaks the chain', () => {
  const rand = mulberry32(0x77aa);
  for (let run = 0; run < 60; run++) {
    const l = createLedger({ customers: CUSTOMERS, now: () => T0 });
    for (let i = 0; i < 12; i++) {
      l.append('credit', { customerId: 'c_0', amount: 1 + Math.floor(rand() * 500) }, { at: T0 + i });
    }
    const base = clone(l._log());

    const del = clone(base);
    const di = Math.floor(rand() * (del.length - 1)); // not the last event: tail truncation needs an anchor
    del.splice(di, 1);
    assert.equal(verifyChain(del).ok, false, 'deleted event');

    const dup = clone(base);
    const si = Math.floor(rand() * dup.length);
    dup.splice(si, 0, clone(dup[si]));
    assert.equal(verifyChain(dup).ok, false, 'duplicated event');

    // Truncation is caught by comparing the head with an independently kept copy.
    const truncated = clone(base);
    truncated.pop();
    assert.equal(verifyChain(truncated).ok, true);
    assert.notEqual(chainDigest(truncated), chainDigest(base));
  }
});

test('property: hash matches node:crypto for random strings', () => {
  const rand = mulberry32(0xf00d);
  for (let i = 0; i < 300; i++) {
    const len = Math.floor(rand() * 120);
    const s = Array.from({ length: len }, () => String.fromCodePoint(32 + Math.floor(rand() * 0x2000))).join('') + i;
    assert.equal(sha256(s), createHash('sha256').update(s, 'utf8').digest('hex'));
  }
});
