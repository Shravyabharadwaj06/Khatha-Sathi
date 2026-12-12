// Pure formatting and row-merging helpers. No React, so they are easy to unit test.

const DAY = 86_400_000;
const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹1,24,000 — Indian grouping, no decimals. */
export function rupees(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${inr.format(Math.round(n))}`;
}

/** Digits only, for inputs and big amount buttons. */
export function amountDigits(value) {
  return String(Math.max(0, Math.round(Number(value) || 0)));
}

export function parseAmountInput(value) {
  const n = Number(String(value ?? '').replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** { kind: 'today' | 'yesterday' | 'days', days } relative to a local calendar day. */
export function relativeDay(ts, now = Date.now()) {
  if (!ts) return { kind: 'none', days: 0 };
  const diff = Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
  if (diff <= 0) return { kind: 'today', days: 0 };
  if (diff === 1) return { kind: 'yesterday', days: 1 };
  return { kind: 'days', days: diff };
}

export function clockTime(ts, locale = 'en-IN') {
  try {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function dayLabel(ts, lang, t) {
  const rel = relativeDay(ts);
  if (rel.kind === 'today') return t(lang, 'common.today');
  if (rel.kind === 'yesterday') return t(lang, 'common.yesterday');
  if (rel.kind === 'days') return t(lang, 'common.daysAgo', { days: rel.days });
  return '';
}

export function shortDate(ts, locale = 'en-IN') {
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  // Indic scripts have combining marks; one base glyph is the safe avatar label.
  if (/[\u0900-\u0dff]/.test(parts[0])) return Array.from(parts[0])[0] || '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export function ageDays(lastAt, now = Date.now()) {
  if (!lastAt) return 0;
  return Math.max(0, Math.floor((now - lastAt) / DAY));
}

/**
 * The Customers screen must show a customer with no entries too. getBalances() only knows
 * customers whose events exist, so merge in every profile.
 */
export function mergeCustomerRows(customers = [], balances = [], now = Date.now()) {
  const byId = new Map(balances.map((row) => [row.customerId, row]));
  return customers
    .map((profile) => {
      const row = byId.get(profile.id);
      return {
        ...profile,
        balance: row?.balance ?? 0,
        given: row?.given ?? 0,
        paid: row?.paid ?? 0,
        writtenOff: row?.writtenOff ?? 0,
        advance: row?.advance ?? 0,
        ageDays: row?.ageDays ?? 0,
        buckets: row?.buckets ?? {},
        entries: row?.entries ?? 0,
        lastAt: row?.lastAt ?? 0,
        lastSeenDays: row?.lastAt ? ageDays(row.lastAt, now) : null
      };
    })
    .sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      if (b.lastAt !== a.lastAt) return b.lastAt - a.lastAt;
      return a.name.localeCompare(b.name);
    });
}

export function totalOverdue(ageing) {
  if (!ageing) return 0;
  return (ageing.d31_60 || 0) + (ageing.d60p || 0);
}

export function lastBalanceFor(row) {
  if (!row) return 'clear';
  if (row.balance > 0) return 'due';
  if (row.balance < 0) return 'advance';
  return 'clear';
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
