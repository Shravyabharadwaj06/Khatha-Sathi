// Pure helpers for charts and payment links (kept separate so they stay testable).
const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function cashflow(state, days = 7, now = Date.now()) {
  const end = startOfDay(now);
  const buckets = Array.from({ length: days }, (_, i) => ({ t: end - (days - 1 - i) * DAY, given: 0, received: 0 }));
  for (const e of state.entries) {
    const b = buckets[Math.floor((startOfDay(e.ts) - buckets[0].t) / DAY)];
    if (b) b[e.type === 'udhaar' ? 'given' : 'received'] += e.amount;
  }
  return buckets;
}

export function recoveryPct(stats) {
  return stats.given ? Math.min(100, Math.round((stats.received / stats.given) * 100)) : 0;
}

export function upiLink({ upi, shop, amount, note }) {
  const q = new URLSearchParams({ pa: upi, pn: shop, am: String(Math.round(amount)), cu: 'INR', tn: note || 'Khata payment' });
  return `upi://pay?${q.toString()}`;
}

export function reminderText({ name, amount, shop, link }) {
  return `Namaste ${name} ji, ${shop} ke khate mein aapka ₹${Number(amount).toLocaleString('en-IN')} baaki hai. UPI se bhej sakte hain: ${link}\nDhanyavaad!`;
}

export const cleanPhone = (v = '') => { const d = String(v).replace(/\D/g, ''); return d.length === 10 ? '91' + d : d.length >= 11 ? d : ''; };
export const waLink = (text, phone) => `https://wa.me/${cleanPhone(phone)}?text=${encodeURIComponent(text)}`;

export function statementText({ name, entries, balance, shop }) {
  const lines = entries.slice(0, 6).map((e) => `${e.date} ${e.type === 'udhaar' ? '+' : '-'}₹${e.amount} ${e.note || ''}`.trim());
  return `${shop} - ${name} ji ka khata\n${lines.join('\n')}\nTotal baaki: ₹${Number(balance).toLocaleString('en-IN')}`;
}

// Who owes money and for how long. Age = days since their last payment
// (or since their first udhaar if they never paid). Oldest first.
export function overdueList(state, now = Date.now()) {
  const out = [];
  for (const name of state.customers) {
    const mine = state.entries.filter((e) => e.customer === name);
    const balance = mine.reduce((n, e) => n + (e.type === 'udhaar' ? e.amount : -e.amount), 0);
    if (balance <= 0) continue;
    const pays = mine.filter((e) => e.type === 'payment').map((e) => e.ts);
    const udh = mine.filter((e) => e.type === 'udhaar').map((e) => e.ts);
    const since = pays.length ? Math.max(...pays) : Math.min(...udh);
    out.push({ name, balance, days: Math.max(0, Math.floor((startOfDay(now) - startOfDay(since)) / DAY)) });
  }
  return out.sort((a, b) => b.days - a.days || b.balance - a.balance);
}

// Shareable read-only "tracking link": a snapshot of one customer's khata is packed into the URL hash,
// so it opens on any device without a backend. It is a snapshot (not live) and is regenerated on share.
const b64 = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function encodeShare({ shop, upi, name, balance, entries, now = Date.now() }) {
  const e = entries.slice(0, 10).map((x) => [x.date, x.type === 'udhaar' ? 'u' : 'p', x.amount, x.note || '']);
  return b64(JSON.stringify({ s: shop, u: upi, n: name, b: balance, t: now, e }));
}
export function decodeShare(hash = '') {
  const m = /^#share=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const d = JSON.parse(unb64(m[1]));
    if (typeof d.n !== 'string' || !Array.isArray(d.e)) return null;
    return { shop: String(d.s || ''), upi: String(d.u || ''), name: d.n, balance: Number(d.b) || 0, at: Number(d.t) || 0,
      entries: d.e.map(([date, k, amount, note]) => ({ date, type: k === 'u' ? 'udhaar' : 'payment', amount: Number(amount) || 0, note: String(note) })) };
  } catch { return null; }
}
export const shareUrl = (origin, payload) => `${origin}/#share=${encodeShare(payload)}`;
