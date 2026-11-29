import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, _tables } from '../src/lib/numberParser.js';
import { parseCommand, matchCustomer, levenshtein } from '../src/lib/nluParser.js';
import { seedState, addEntry, deleteEntry, balanceOf, summary, customerRows, toCSV } from '../src/lib/ledger.js';

const NAMES = ['Lakshmi', 'Ramesh', 'Ganesh', 'Meena', 'Shanti', 'Priya', 'Suresh', 'Anil'];

test('Hindi table has 100 entries and key anchors', () => {
  assert.equal(_tables.HINDI_0_99.length, 100);
  assert.equal(_tables.HINDI_0_99[40], 'chalis');
  assert.equal(_tables.HINDI_0_99[99], 'ninyanave');
  assert.equal(_tables.HINDI_0_99[25], 'pachchis');
});

test('parseAmount: digits in many scripts', () => {
  assert.equal(parseAmount('Ramesh ka 340 udhaar'), 340);
  assert.equal(parseAmount('₹1,200 payment'), 1200);
  assert.equal(parseAmount('रमेश का ३४० उधार'), 340);
  assert.equal(parseAmount('ರಮೇಶ್ ೩೪೦'), 340);
});

test('parseAmount: Hinglish and English words', () => {
  assert.equal(parseAmount('teen sau chaalis rupaye'), 340);
  assert.equal(parseAmount('do sau'), 200);
  assert.equal(parseAmount('ek hazaar paanch sau'), 1500);
  assert.equal(parseAmount('dedh sau'), 150);
  assert.equal(parseAmount('dhai hazaar'), 2500);
  assert.equal(parseAmount('sadhe teen sau'), 350);
  assert.equal(parseAmount('do lakh'), 200000);
  assert.equal(parseAmount('three hundred forty'), 340);
  assert.equal(parseAmount('तीन सौ चालीस'), 340);
  assert.equal(parseAmount('pachchis'), 25);
});

test('parseAmount: "de do" is not the number 2, no number -> null', () => {
  assert.equal(parseAmount('Ramesh ko udhaar de do'), null);
  assert.equal(parseAmount('hello there'), null);
});

test('parseCommand: the five demo sentences', () => {
  let r = parseCommand('Ramesh ka 340 udhaar.', NAMES);
  assert.deepEqual([r.intent, r.customer, r.amount, r.known], ['udhaar', 'Ramesh', 340, true]);
  r = parseCommand('Suresh ne 200 rupaye diye.', NAMES);
  assert.deepEqual([r.intent, r.customer, r.amount], ['payment', 'Suresh', 200]);
  r = parseCommand('Ramesh ka total kitna hai?', NAMES);
  assert.deepEqual([r.intent, r.customer], ['balance', 'Ramesh']);
  r = parseCommand('Priya ne 300 diye.', NAMES);
  assert.deepEqual([r.intent, r.customer, r.amount], ['payment', 'Priya', 300]);
});

test('parseCommand: free-form Hinglish, new customer, noisy spelling', () => {
  let r = parseCommand('Ramesh ko teen sau chalis rupaye udhaar diya', NAMES);
  assert.deepEqual([r.intent, r.customer, r.amount], ['udhaar', 'Ramesh', 340]); // "udhaar diya" = credit given
  r = parseCommand('rammesh ne paanch sau diye', NAMES);
  assert.deepEqual([r.intent, r.customer, r.amount], ['payment', 'Ramesh', 500]);
  r = parseCommand('Kavitha ka 250 udhaar', NAMES);
  assert.deepEqual([r.customer, r.known], ['Kavitha', false]);
  r = parseCommand('lakshmi ka 450 udhaar atta aur tel ke liye', NAMES);
  assert.equal(r.note, 'Atta aur tel');
  r = parseCommand('Anil ne 500 wapas kiye', NAMES);
  assert.equal(r.intent, 'payment');
});

test('parseCommand: reports issues instead of guessing', () => {
  const r = parseCommand('namaste', NAMES);
  assert.equal(r.intent, 'unknown');
  assert.ok(r.issues.length >= 1);
  const r2 = parseCommand('Ramesh ka udhaar', NAMES);
  assert.ok(r2.issues.includes('Amount nahi mila'));
});

test('fuzzy helpers', () => {
  assert.equal(levenshtein('ramesh', 'rammesh'), 1);
  assert.equal(matchCustomer('suresh', NAMES).name, 'Suresh');
  assert.equal(matchCustomer('xyz', NAMES), null);
});

test('ledger: seed balances match the demo screen', () => {
  const s = seedState(new Date('2026-11-29T10:00:00'));
  const bal = Object.fromEntries(customerRows(s).map((r) => [r.name, r.balance]));
  assert.deepEqual(bal, { Lakshmi: 900, Ramesh: 680, Ganesh: 600, Meena: 150, Shanti: 100, Priya: 80, Suresh: 50, Anil: 0 });
  assert.equal(summary(s).outstanding, 2560);
});

test('ledger: add, new customer, delete, validation, CSV', () => {
  let s = seedState();
  s = addEntry(s, { customer: 'ramesh', amount: 100, type: 'udhaar' });
  assert.equal(balanceOf(s, 'Ramesh'), 780);
  s = addEntry(s, { customer: 'Kavitha', amount: 250, type: 'udhaar', note: 'Atta' });
  assert.equal(s.customers[0], 'Kavitha');
  const id = s.entries[0].id;
  s = deleteEntry(s, id);
  assert.equal(balanceOf(s, 'Kavitha'), 0);
  assert.throws(() => addEntry(s, { customer: 'X', amount: 0, type: 'udhaar' }));
  assert.throws(() => addEntry(s, { customer: 'X', amount: 5, type: 'balance' }));
  assert.equal(toCSV(s).split('\n').length, s.entries.length + 1);
});
