// Ledger = list of entries (single source of truth). Balances are always derived,
// so deleting/undoing an entry can never leave the totals wrong.
import { SEED_CUSTOMERS, SEED_ENTRIES } from './seed.js';

const KEY = 'khata-saathi-ledger-v1';

export const fmt = (n) => '₹' + Number(n).toLocaleString('en-IN');

export function formatDate(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}
export const formatTime = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const daysAgo = (n, now) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };

export function seedState(now = new Date()) {
  return {
    customers: [...SEED_CUSTOMERS],
    entries: SEED_ENTRIES.map(([customer, note, amount, type, time, ago], i) => ({
      id: i + 1, customer, note, amount, type, time, date: formatDate(daysAgo(ago, now)), ts: daysAgo(ago, now).getTime(),
    })),
  };
}

export function loadState() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (Array.isArray(s.customers) && Array.isArray(s.entries)) return s;
    }
  } catch { /* storage blocked or corrupt -> fall back to seed */ }
  return seedState();
}

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

export function resetState() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return seedState();
}

export function balanceOf(state, name) {
  return state.entries
    .filter((e) => e.customer.toLowerCase() === name.toLowerCase())
    .reduce((n, e) => n + (e.type === 'udhaar' ? e.amount : -e.amount), 0);
}

export function addEntry(state, { customer, amount, type, note }, now = new Date()) {
  if (!customer || !(amount > 0) || !['udhaar', 'payment'].includes(type)) throw new Error('Invalid entry');
  const existing = state.customers.find((c) => c.toLowerCase() === customer.toLowerCase());
  const name = existing || customer;
  const entry = {
    id: Math.max(0, ...state.entries.map((e) => e.id)) + 1,
    customer: name, amount: Math.round(amount), type, note: note || (type === 'payment' ? 'Cash payment' : 'Voice entry'),
    time: formatTime(now), date: formatDate(now), ts: now.getTime(),
  };
  return { customers: existing ? state.customers : [name, ...state.customers], entries: [entry, ...state.entries] };
}

export function deleteEntry(state, id) {
  return { ...state, entries: state.entries.filter((e) => e.id !== id) };
}

export function customerRows(state) {
  return state.customers.map((name) => {
    const mine = state.entries.filter((e) => e.customer === name);
    const last = mine.sort((a, b) => b.ts - a.ts)[0];
    return {
      name, balance: Math.max(0, balanceOf(state, name)), count: mine.length,
      last: last ? `${fmt(last.amount)} ${last.type}` : 'No entries yet', lastDate: last?.date,
    };
  }).sort((a, b) => b.balance - a.balance);
}

export function summary(state) {
  const sum = (t) => state.entries.filter((e) => e.type === t).reduce((n, e) => n + e.amount, 0);
  const rows = customerRows(state);
  return {
    given: sum('udhaar'), received: sum('payment'),
    outstanding: rows.reduce((n, r) => n + r.balance, 0), pending: rows.filter((r) => r.balance > 0).length, customers: rows.length,
  };
}

export function toCSV(state) {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const head = ['Date', 'Time', 'Customer', 'Type', 'Amount', 'Note'];
  return [head.join(','), ...state.entries.map((e) => [e.date, e.time, e.customer, e.type, e.amount, e.note].map(esc).join(','))].join('\n');
}
