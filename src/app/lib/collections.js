// Collections engine: promise parsing, due/broken status and promise fulfillment.
// Pure functions only. Ledger events remain the source of truth; every result is derived.

import { startOfDay } from './format.js';
import { parseAmounts, normalizeDigits } from '../../nlu/numbers.js';

const DAY = 86_400_000;
const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (phrase, flags = 'iu') => new RegExp(`(?:^|[^\p{L}\p{N}])${escapeRegExp(phrase)}(?=$|[^\p{L}\p{N}])`, flags);
const norm = (value) => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const compactName = (value) => norm(value).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const PROMISE_WORDS = new RegExp(
  [
    'dunga', 'dungee', 'de dunga', 'de doonga', 'payment dunga', 'pay dunga', 'pay karunga',
    'payment kar dunga', 'pay kar dunga', 'will pay', 'will give', 'pay by', 'promise',
    'ಕೊಡ್ತೀನಿ', 'ಕೊಡುತ್ತೇನೆ', 'ಕೊಡುತ್ತೇನೆ', 'ಪಾವತಿಸ್ತೀನಿ', 'ಪಾವತಿ ಮಾಡ್ತೀನಿ',
    'दूंगा', 'दे दूंगा', 'भुगतान करूंगा', 'भुगतान करूँगा', 'चुकता करूंगा', 'दे दूँ'
  ].join('|'),
  'i'
);

const FUTURE_DATE_WORDS = /\b(aaj|today|tomorrow|kal|kalko|parso|parsoon|apres|aaj|āj|kal|kal tak|in\s+\d+\s*(day|din|दिन|ದಿನ)|by\s+(mon|tue|wed|thu|fri|sat|sun|sunday|monday|tuesday|wednesday|thursday|friday|saturday)|ರೋಜು|ನಾಳೆ|ನಾಳೆಗೆ|ನಾಡಿದ್ದು|आज|कल|परसों|दिन|दिनों)\b/i;

export function hasPromiseSignal(text) {
  const t = String(text || '').normalize('NFKC');
  return PROMISE_WORDS.test(t) || (FUTURE_DATE_WORDS.test(t) && /\b(pay|payment|pay|dunga|dunga|de|payim|ಪಾವತಿ|ಕೊಡ್|भुगतान|दे)\b/i.test(t));
}

const MONTHS = {
  jan: 0, janwary: 0, january: 0, jani: 0, jana: 0, 'jan': 0,
  feb: 1, febvar: 1, febmarch: 1, febcrep: 1, february: 1, fevri: 1, ferit: 1,
  mar: 2, march: 2, marchy: 2,
  apr: 3, april: 3, aprily: 3,
  may: 4, mayu: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, augst: 7, august: 7,
  sep: 8, sept: 8, september: 8, septyam: 8,
  oct: 9, octber: 9, october: 9,
  nov: 10, novembar: 10, november: 10,
  dec: 11, december: 11, disambar: 11
};

const WEEKDAYS = {
  sunday: 0, sundayb: 0, ravivar: 0, ravi: 0, bhanuvara: 0, 'ಭಾನುವಾರ': 0, 'ರವಿವಾರ': 0,
  monday: 1, mondayy: 1, somvar: 1, som: 1, somavara: 1, 'ಸೋಮವಾರ': 1, 'ಸೋಮವಾರ': 1,
  tuesday: 2, Tuesday: 2, mangalvar: 2, mangal: 2, mangalavara: 2, 'ಮಂಗಳವಾರ': 2,
  wednesday: 3, wednesdayy: 3, budhvar: 3, budh: 3, budhavara: 3, 'ಬುಧವಾರ': 3,
  thursday: 4, thursdayy: 4, guruvar: 4, bruhaspativar: 4, guruvara: 4, 'ಗುರುವಾರ': 4,
  friday: 5, fridayy: 5, shukravar: 5, shukra: 5, shukravara: 5, 'ಶುಕ್ರವಾರ': 5,
  saturday: 6, saturdayy: 6, shanivar: 6, shani: 6, shanivara: 6, 'ಶನಿವಾರ': 6
};

function atStart(ts) {
  return startOfDay(ts);
}

function parseExplicitDate(text, now) {
  const normalized = normalizeDigits(String(text)).toLowerCase();

  const dmy = normalized.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    let year = dmy[3] ? Number(dmy[3]) : new Date(now).getFullYear();
    if (year < 100) year += 2000;
    const date = new Date(year, month, day);
    if (!Number.isNaN(date.getTime()) && date.getDate() === day && date.getMonth() === month) {
      if (!dmy[3] && startOfDay(date.getTime()) < startOfDay(now)) date.setFullYear(year + 1);
      return date.getTime();
    }
  }

  const wordDate = normalized.match(/(?:^|[^\p{L}\p{N}])(\d{1,2})\s*(january|jan|janwary|feb|febmarch|march|marchy|apr|april|may|june|jun|july|jul|august|aug|september|sep|october|oct|november|nov|december|dec|januar|februar|mart|april|mayy|june|july|august|september|oktober|desember|ಜನವರಿ|ಫೆಬ್ರವರಿ|ಮಾರ್ಚ್|ಏಪ್ರಿಲ್|ಮೇ|ಜೂನ್|ಜುಲೈ|ಆಗಸ್ಟ್|ಸೆಪ್ಟೆಂಬರ್|ಅಕ್ಟೋಬರ್|ನವೆಂಬರ್|ಡಿಸೆಂಬರ್|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)(?:\s*,?\s*(\d{2,4}))?(?=$|[^\p{L}\p{N}])/iu);
  if (wordDate) {
    const rawMonth = wordDate[2].toLowerCase();
    const aliases = {
      'ಜನವರಿ': 0, 'ಫೆಬ್ರವರಿ': 1, 'ಮಾರ್ಚ್': 2, 'ಏಪ್ರಿಲ್': 3, 'ಮೇ': 4, 'ಜೂನ್': 5, 'ಜುಲೈ': 6,
      'ಆಗಸ್ಟ್': 7, 'ಸೆಪ್ಟೆಂಬರ್': 8, 'ಅಕ್ಟೋಬರ್': 9, 'ನವೆಂಬರ್': 10, 'ಡಿಸೆಂಬರ್': 11,
      'जनवरी': 0, 'फ़रवरी': 1, 'फरवरी': 1, 'मार्च': 2, 'अप्रैल': 3, 'मई': 4, 'जून': 5,
      'जुलाई': 6, 'अगस्त': 7, 'सितंबर': 8, 'अक्टूबर': 9, 'नवंबर': 10, 'दिसंबर': 11
    };
    const month = aliases[rawMonth] ?? MONTHS[rawMonth];
    if (month != null) {
      const day = Number(wordDate[1]);
      let year = wordDate[3] ? Number(wordDate[3]) : new Date(now).getFullYear();
      if (year < 100) year += 2000;
      const date = new Date(year, month, day);
      if (!Number.isNaN(date.getTime()) && date.getDate() === day) {
        if (!wordDate[3] && startOfDay(date.getTime()) < startOfDay(now)) date.setFullYear(year + 1);
        return date.getTime();
      }
    }
  }
  return null;
}

/** Parse the promise date fragment. Returns local midnight/epoch ms or null. */
export function parsePromiseDate(text, now = Date.now()) {
  const t = normalizeDigits(String(text || '')).toLowerCase();
  const today = atStart(now);

  if (['today', 'aaj', 'āj', 'आज', 'ಇವತ್ತು', 'ಇಂದು'].some((word) => wordRe(word).test(t))) return today;
  if (['tomorrow', 'kal', 'kalko', 'कल', 'ನಾಳೆ', 'ನಾಳೆಗೆ'].some((word) => wordRe(word).test(t))) return today + DAY;
  if (['day after tomorrow', 'parso', 'parsoon', 'परसों', 'ನಾಡಿದ್ದು', 'ನಾಡದು'].some((word) => wordRe(word).test(t))) return today + 2 * DAY;

  const inDays = t.match(/(?:in|next)?\s*(\d{1,3})\s*(?:day|days|din|दिन|ದಿನ)\s*(?:baad|बाद|ನಂತರ|nastara)?/i);
  if (inDays) return today + Number(inDays[1]) * DAY;

  const explicit = parseExplicitDate(t, now);
  if (explicit !== null) return explicit;

  for (const [word, weekday] of Object.entries(WEEKDAYS)) {
    const re = new RegExp(`\\b(?:next\\s+)?${word}\\b`, 'i');
    if (wordRe(word).test(t)) {
      const current = new Date(now).getDay();
      let delta = (weekday - current + 7) % 7;
      if (delta === 0 || /\bnext\b/i.test(t)) delta += delta === 0 ? 7 : 0;
      if (delta === 0) delta = 7;
      return today + delta * DAY;
    }
  }
  return null;
}

/** Parse a spoken promise. Missing amount is allowed so callers can use the current balance. */
export function parsePromiseCommand(text, customers = [], { now = Date.now() } = {}) {
  const raw = String(text || '');
  if (!hasPromiseSignal(raw)) return null;
  const dueAt = parsePromiseDate(raw, now);
  if (dueAt === null) return null;

  const amountMatch = parseAmounts(raw).sort((a, b) => b.value - a.value)[0];
  const amount = amountMatch?.value || null;

  const wanted = compactName(raw);
  const sorted = [...(customers || [])].sort((a, b) => {
    const longest = (c) => Math.max(0, ...[c.name, ...(c.aliases || [])].map((n) => compactName(n).length));
    return longest(b) - longest(a);
  });
  const customer = sorted.find((c) => {
    const names = [c?.name, ...(c?.aliases || [])].map(compactName).filter(Boolean);
    return names.some((name) => wanted.split(' ').join(' ').includes(name));
  }) || null;

  return {
    customerId: customer?.id || null,
    customerName: customer?.name || null,
    amount,
    dueAt,
    raw: raw.slice(0, 300)
  };
}

/** Apply corrections to payment amounts while preserving original order and event ids. */
function effectivePaymentEvents(events) {
  const byId = new Map();
  for (const event of events || []) {
    if (['credit', 'payment', 'writeoff'].includes(event.type)) {
      byId.set(event.id, {
        id: event.id,
        type: event.type,
        customerId: event.data.customerId,
        amount: Number(event.data.amount) || 0,
        at: event.at
      });
    }
  }

  const voided = new Set((events || []).filter((event) => event.type === 'undo').map((event) => event.data?.targetId));
  for (const event of events || []) {
    if (event.type !== 'correction') continue;
    const target = byId.get(event.data?.targetId);
    if (!target) continue;
    if (event.data.patch?.amount !== undefined) target.amount = Number(event.data.patch.amount) || 0;
    if (event.data.patch?.customerId !== undefined) target.customerId = event.data.patch.customerId;
    if (event.data.patch?.type !== undefined) target.type = event.data.patch.type;
  }

  return [...byId.values()]
    .filter((event) => event.type === 'payment' && !voided.has(event.id))
    .sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
}

/** Attach paid/remaining/status to every promise, allocating payments in chronological order. */
export function annotatePromises(events, now = Date.now()) {
  // Ledger seq is the authoritative creation order. IDs are random hashes.
  const ordered = [...(events || [])].map((event, index) => ({ event, index })).sort((a, b) =>
    (a.event.at - b.event.at) || ((a.event.seq ?? a.index) - (b.event.seq ?? b.index))
  ).map(({ event }) => event);
  const promises = ordered.filter((event) => event.type === 'promise').map((event) => ({
    eventId: event.id,
    customerId: event.data.customerId,
    amount: Number(event.data.amount) || 0,
    dueAt: Number(event.data.dueAt),
    createdAt: event.at,
    actor: event.actor || 'owner',
    paid: 0,
    fulfilledAt: null
  }));
  const openByCustomer = new Map();
  const byId = new Map(promises.map((promise) => [promise.eventId, promise]));
  const paymentMap = new Map(effectivePaymentEvents(events).map((event) => [event.id, event]));

  // A payment can only satisfy promises made before it. Walk chronologically so
  // payments are allocated to the oldest outstanding promise for that customer.
  for (const event of ordered) {
    if (event.type === 'promise') {
      const promise = byId.get(event.id);
      if (!openByCustomer.has(event.data.customerId)) openByCustomer.set(event.data.customerId, []);
      openByCustomer.get(event.data.customerId).push(promise);
      continue;
    }
    if (event.type !== 'payment') continue;
    const payment = paymentMap.get(event.id);
    if (!payment) continue;
    let remaining = payment.amount;
    const queue = openByCustomer.get(payment.customerId) || [];
    for (const promise of queue) {
      if (remaining <= 0) break;
      if (promise.fulfilledAt) continue;
      const need = Math.max(0, promise.amount - promise.paid);
      const take = Math.min(need, remaining);
      promise.paid += take;
      remaining -= take;
      if (promise.paid >= promise.amount) promise.fulfilledAt = payment.at;
    }
  }

  return promises.map((promise) => ({
    ...promise,
    remaining: Math.max(0, promise.amount - promise.paid),
    status: promise.fulfilledAt
      ? 'fulfilled'
      : now > startOfDay(promise.dueAt) + DAY - 1
        ? 'broken'
        : startOfDay(now) === startOfDay(promise.dueAt) ? 'due' : 'pending'
  }));
}

export function getPromiseStats(events, now = Date.now()) {
  const annotated = annotatePromises(events, now);
  const byCustomer = new Map();
  for (const promise of annotated) {
    const stats = byCustomer.get(promise.customerId) || { kept: 0, broken: 0, pending: 0, due: 0, lastPromiseAt: 0, lastDueAt: 0 };
    if (promise.status === 'fulfilled') stats.kept += 1;
    else if (promise.status === 'broken') stats.broken += 1;
    else stats.pending += 1;
    if (promise.status === 'due') stats.due += 1;
    stats.lastPromiseAt = Math.max(stats.lastPromiseAt, promise.createdAt);
    stats.lastDueAt = Math.max(stats.lastDueAt, promise.dueAt);
    byCustomer.set(promise.customerId, stats);
  }
  return { all: annotated, byCustomer };
}

/** Merge live balances with promise history into the rows the Collections UI needs. */
export function buildCollectionPlan({ customers = [], balances = [], events = [], now = Date.now() } = {}) {
  const balanceById = new Map((balances || []).map((row) => [row.customerId, row]));
  const stats = getPromiseStats(events, now);
  const byCustomer = new Map();
  for (const promise of stats.all) {
    if (promise.fulfilledAt) continue;
    const list = byCustomer.get(promise.customerId) || [];
    list.push(promise);
    byCustomer.set(promise.customerId, list);
  }

  const rows = [];
  for (const customer of customers || []) {
    const row = balanceById.get(customer.id) || {};
    const balance = Math.max(0, Number(row.balance ?? customer.balance ?? 0) || 0);
    if (balance <= 0) continue;
    const active = (byCustomer.get(customer.id) || []).slice().sort((a, b) => a.dueAt - b.dueAt);
    if (!active.length) continue;
    const stat = stats.byCustomer.get(customer.id) || { kept: 0, broken: 0, pending: 0 };
    const broken = active.find((p) => p.status === 'broken');
    const due = active.find((p) => p.status === 'due');
    const focus = broken || due || active[0];
    const status = broken ? 'broken' : due ? 'due' : 'promised';
    rows.push({
      customer,
      customerId: customer.id,
      name: customer.name || '',
      phone: customer.phone || '',
      balance,
      status,
      dueAt: focus.dueAt,
      overdueDays: Math.max(0, Math.floor((startOfDay(now) - startOfDay(focus.dueAt)) / DAY)),
      promiseAmount: focus.amount,
      promiseRemaining: focus.remaining,
      promiseId: focus.eventId,
      brokenCount: stat.broken,
      keptCount: stat.kept,
      pendingCount: stat.pending + stat.due,
      lastPromiseAt: Math.max(...active.map((p) => p.createdAt)),
      ageDays: Number(row.ageDays ?? customer.ageDays ?? 0) || 0
    });
  }
  const weight = { broken: 0, due: 1, promised: 2 };
  return rows.sort((a, b) => (weight[a.status] - weight[b.status]) || a.dueAt - b.dueAt || b.balance - a.balance);
}

export function summarizeCollectionPlan(rows = []) {
  const summary = { due: 0, promised: 0, broken: 0, totalOutstanding: 0, brokenOutstanding: 0 };
  for (const row of rows) {
    summary[row.status] += 1;
    summary.totalOutstanding += row.balance;
    if (row.status === 'broken') summary.brokenOutstanding += row.balance;
  }
  return summary;
}
