// Bahi import: turn (OCR or pasted) text into proposed entries.
// Deterministic, no LLM. Each line is a candidate: a name, an amount, and an optional
// type hint. Lines that don't parse are dropped (the shopkeeper reviews before saving).

const CREDIT_WORDS = ['udhaar', 'udhar', 'udhari', 'credit', 'khata', 'khate', 'sala', 'ઉધાર', 'ઉધાર ', 'उधार', 'खाता', 'साल'];
const PAY_WORDS = ['diye', 'diya', 'jama', 'chukaye', 'chukaya', 'wapas', 'paid', 'payment', 'ಕೊಟ್ಟರು', 'ಹಿಂದಿರುಗಿಸಿದರು', 'दिए', 'दिया', 'जमा', 'चुकाए', 'भुगतान'];
const WRITEOFF_WORDS = ['maaf', 'muaf', 'write off', 'writeoff', 'chhod', 'ಮನ್ನಿಸಿ', 'ಮಾಫಿ', 'माफ'];
const NAME_SEPARATORS = /[\s:=,;·|]+/;

const has = (text, words) => words.some((w) => text.includes(w));

/** Strip a trailing type word from a segment, returning { core, type }. */
export function classifySegment(segment) {
  const t = String(segment || '').toLowerCase();
  let type = null;
  if (has(t, WRITEOFF_WORDS)) type = 'writeoff';
  else if (has(t, PAY_WORDS)) type = 'payment';
  else if (has(t, CREDIT_WORDS)) type = 'credit';
  return { core: String(segment || '').trim(), type };
}

/** Parse one line into { customerName, amount, type } or null. */
export function parseBahiLine(line) {
  const raw = String(line || '').trim();
  if (!raw) return null;

  // Amount: digits, possibly with Indian separators (1,200 / 1.200) or Naacal Arabic.
  const amountMatch = raw.match(/(\d[\d,\. ]*\d|\d)/);
  if (!amountMatch) return null;
  const amount = Number(amountMatch[1].replace(/[^\d]/g, ''));
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) return null;

  // Type from the line (default: credit — the shop's default direction).
  const { core, type } = classifySegment(raw);

  // Name: the text before/around the amount, minus the amount and the type word.
  const withoutAmount = core.replace(amountMatch[0], ' ');
  const tokens = withoutAmount
    .split(NAME_SEPARATORS)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !has(s.toLowerCase(), [...CREDIT_WORDS, ...PAY_WORDS, ...WRITEOFF_WORDS]))
    .filter((s) => !/^[\d.,₹$]+$/.test(s));

  // Drop numeric-ish tokens (partial amounts like "1 200").
  const cleaned = tokens.filter((s) => !/^[\d.,]+$/.test(s));
  const name = cleaned.join(' ').replace(/^(udhaar|udhar|उधार|ਉਧਾਰ|खाता|खाता|खाते)\s*/i, '').trim();
  if (!name) return null;

  return {
    customerName: name,
    amount,
    type: type || 'credit',
    items: [],
    raw: raw.slice(0, 200)
  };
}

/** Parse multi-line OCR/pasted text into proposed entries. */
export function parseBahiText(text) {
  const lines = String(text || '').split(/\r?\n/);
  const entries = [];
  for (const line of lines) {
    const parsed = parseBahiLine(line);
    if (parsed) entries.push(parsed);
  }
  return entries;
}

/** Match a proposed entry's customerName against the existing customers. */
export function matchProposed(entry, customers = []) {
  const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const normEntry = norm(entry.customerName);
  if (!normEntry) return { ...entry, customerId: null, matched: false };
  const found = (customers || []).find((c) =>
    norm(c.name) === normEntry || (c.aliases || []).some((a) => norm(a) === normEntry)
  );
  return { ...entry, customerId: found ? found.id : null, matched: Boolean(found), matchedName: found?.name || null };
}

/** Total-check: verify each proposed entry is internally consistent (amount > 0, name present). */
export function checkBahiEntries(entries) {
  return entries.map((e) => ({
    ...e,
    ok: Number.isInteger(e.amount) && e.amount > 0 && Boolean(e.customerName),
    reason: !e.customerName ? 'no-name' : !Number.isInteger(e.amount) || e.amount <= 0 ? 'no-amount' : null
  }));
}
