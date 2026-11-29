// Intent + customer extraction for Hinglish / English / Hindi khata commands.
import { parseAmount, normalizeDigits } from './numberParser.js';

const UDHAAR_WORDS = ['udhaar', 'udhar', 'udhari', 'credit', 'उधार', 'उधारी', 'borrowed', 'baaki likho', 'likh do', 'likho'];
const PAYMENT_WORDS = ['diye', 'diya', 'diyee', 'payment', 'paid', 'pay', 'jama', 'mila', 'mile', 'wapas', 'chukaya',
  'chuka', 'returned', 'repaid', 'दिए', 'दिये', 'दिया', 'भुगतान', 'जमा', 'चुकाए', 'चुकाया', 'मिले', 'मिला'];
const REPAY_WORDS = ['chukaya', 'chuka', 'wapas', 'repaid', 'returned', 'चुकाए', 'चुकाया'];
const BALANCE_WORDS = ['kitna', 'kitne', 'baaki', 'balance', 'total', 'hisab', 'hisaab', 'owe', 'owes', 'how much',
  'कितना', 'कितने', 'बाकी', 'हिसाब', 'बैलेंस'];
const PARTICLES = ['ka', 'ki', 'ke', 'ko', 'ne', 'se', 'का', 'की', 'के', 'को', 'ने', 'से', 'for', 'of'];
const STOP = new Set([
  ...UDHAAR_WORDS, ...PAYMENT_WORDS, ...BALANCE_WORDS, ...PARTICLES,
  'rupaye', 'rupay', 'rupees', 'rupee', 'rs', 'inr', 'hai', 'hain', 'tha', 'the', 'aaj', 'abhi', 'kal', 'please', 'pls',
  'रुपये', 'रुपए', 'है', 'हैं', 'था', 'आज', 'mein', 'me', 'में', 'to', 'the', 'a', 'de', 'do', 'kar', 'likh', 'likho',
]);

const hasWord = (text, words) =>
  words.some((w) => (w.includes(' ') ? text.includes(w) : new RegExp(`(^|\\s)${w}(?=\\s|$)`, 'u').test(text)));

export function normalizeText(raw) {
  return normalizeDigits(String(raw || ''))
    .toLowerCase()
    .replace(/₹/g, ' rupaye ')
    .replace(/[?!.,;:"“”'’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectIntent(text) {
  const t = normalizeText(text);
  const asksBalance = /kitna|kitne|how much|balance|hisab|hisaab|owe|कितना|कितने|हिसाब|बैलेंस/.test(t);
  if (asksBalance || (/(^|\s)(total|baaki|बाकी)(\s|$)/.test(t) && parseAmount(t) === null)) return 'balance';
  if (hasWord(t, REPAY_WORDS)) return 'payment';
  if (hasWord(t, UDHAAR_WORDS)) return 'udhaar';
  if (hasWord(t, PAYMENT_WORDS)) return 'payment';
  return 'unknown';
}

// --- fuzzy customer matching ---------------------------------------------
export function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

// Speech engines spell names differently; collapse common variants.
const phonetic = (s) =>
  s.toLowerCase().replace(/(.)\1+/g, '$1').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/[aeiou]+/g, 'a');

export function matchCustomer(token, names) {
  const t = token.toLowerCase();
  let best = null;
  for (const name of names) {
    const n = name.toLowerCase();
    let score = 0;
    if (n === t) score = 1;
    else if (phonetic(n) === phonetic(t)) score = 0.9;
    else {
      const d = levenshtein(n, t);
      const limit = n.length >= 6 ? 2 : 1;
      if (d <= limit && t.length >= 3) score = 0.8 - d * 0.1;
    }
    if (score && (!best || score > best.score)) best = { name, score };
  }
  return best;
}

const capitalize = (s) => s.trim().replace(/^./u, (c) => c.toUpperCase());

/**
 * parseCommand("Ramesh ka teen sau chalis udhaar", ["Ramesh", ...]) ->
 * { intent, customer, amount, note, known, confidence, issues[] }
 */
export function parseCommand(raw, customerNames = []) {
  const text = normalizeText(raw);
  const intent = detectIntent(text);
  const amount = parseAmount(text);
  const tokens = text.split(' ').filter(Boolean);

  // 1) a known customer mentioned anywhere (fuzzy)
  let customer = null, known = false, score = 0;
  for (const tok of tokens) {
    if (STOP.has(tok) || /\d/.test(tok)) continue;
    const m = matchCustomer(tok, customerNames);
    if (m && m.score > score) { customer = m.name; known = true; score = m.score; }
  }
  // 2) otherwise the first non-stop, non-number word is a new customer name
  if (!customer) {
    const cand = tokens.find((tok, i) => {
      if (STOP.has(tok) || /\d/.test(tok)) return false;
      return parseAmount(tok) === null && i < 4;
    });
    if (cand) customer = capitalize(cand);
  }

  // optional note: words after "mein" / "liye" / "for", e.g. "... udhaar atta aur tel ke liye"
  let note = intent === 'payment' ? 'Cash payment' : intent === 'udhaar' ? 'Voice entry' : 'Current balance';
  const m = text.match(/(?:udhaar|udhar|उधार)\s+(.+?)\s+ke liye$/) || text.match(/(?:\bfor\b|\bmein\b|\bme\b)\s+(.+)$/);
  if (m && intent === 'udhaar') note = capitalize(m[1].replace(/\s+(udhaar|hai|hain)$/g, '')).slice(0, 40);

  const issues = [];
  if (intent === 'unknown') issues.push('Udhaar ya payment samajh nahi aaya');
  if (!customer) issues.push('Customer ka naam nahi mila');
  if (intent !== 'balance' && !amount) issues.push('Amount nahi mila');
  const confidence = Math.max(0, 1 - issues.length * 0.34) * (known ? 1 : 0.9);

  return { intent, customer, amount: amount ?? 0, note, known, confidence: Number(confidence.toFixed(2)), issues, transcript: String(raw).trim() };
}
