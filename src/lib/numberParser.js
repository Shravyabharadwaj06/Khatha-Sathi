// Amount extraction from spoken/typed text.
// Handles: digits (Latin, Devanagari, Kannada), Hinglish number words
// ("teen sau chaalis"), Devanagari words, English words, and "dedh/dhai/sadhe".

const HINDI_0_99 = (
  'shunya ek do teen char paanch chhe saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnis ' +
  'bees ikkis baais teis chaubis pachchis chhabbis sattais atthais untis tees ikattis battis taintis chauntis paintis ' +
  'chhattis saintis adtis untalis chalis iktalis bayalis taitalis chavalis paintalis chhiyalis saitalis artalis unchas ' +
  'pachas ikyavan baavan tirpan chauvan pachpan chhappan sattavan atthavan unsath saath iksath baasath tirsath chausath ' +
  'painsath chhiyasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar ' +
  'satattar atthattar unasi assi ikyasi bayasi tirasi chaurasi pachasi chhiyasi sattasi atthasi navasi nabbe ikyanave ' +
  'baanave tiranave chauranave pachanave chhiyanave sattanave atthanave ninyanave'
).split(' ');

// Common alternate spellings (speech engines and typists vary a lot).
const ALIASES = {
  panch: 5, paanch: 5, pach: 5, che: 6, chah: 6, chhah: 6, chhe: 6, aat: 8, nao: 9,
  chaalis: 40, chaaalis: 40, pachaas: 50, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  bis: 20, tis: 30, tees: 30, pachis: 25, pachchis: 25, pachees: 25, barah: 12, bara: 12, tera: 13,
  gyaarah: 11, gyarah: 11, pandra: 15, solah: 16, ek: 1, teen: 3, chaar: 4, 
};

const ENGLISH = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};

// Devanagari number words (what hi-IN speech recognition often returns).
const DEVANAGARI = {
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};
const DEVANAGARI_MULT = { 'सौ': 100, 'हज़ार': 1000, 'हजार': 1000, 'लाख': 100000 };
const ROMAN_MULT = {
  sau: 100, hundred: 100, hazaar: 1000, hazar: 1000, hajar: 1000, thousand: 1000, lakh: 100000, lac: 100000,
};
const FRACTIONS = { dedh: 1.5, derh: 1.5, dhai: 2.5, dhaai: 2.5 };

export function normalizeDigits(s) {
  return String(s)
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))   // Devanagari
    .replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0x0ce6));  // Kannada
}

// Classify one token: {kind:'num'|'mult'|'frac'|'sadhe', value}
function classify(tok) {
  if (tok === 'sadhe' || tok === 'साढ़े' || tok === 'साढे') return { kind: 'sadhe' };
  if (tok in FRACTIONS) return { kind: 'frac', value: FRACTIONS[tok] };
  if (tok in ROMAN_MULT) return { kind: 'mult', value: ROMAN_MULT[tok] };
  if (tok in DEVANAGARI_MULT) return { kind: 'mult', value: DEVANAGARI_MULT[tok] };
  if (tok in ENGLISH) return { kind: 'num', value: ENGLISH[tok] };
  if (tok in DEVANAGARI) return { kind: 'num', value: DEVANAGARI[tok] };
  if (tok in ALIASES) return { kind: 'num', value: ALIASES[tok] };
  const i = HINDI_0_99.indexOf(tok);
  if (i > 0) return { kind: 'num', value: i };
  return null;
}

// Convert a run of classified tokens into a number.
function evaluateRun(run) {
  let total = 0, chunk = 0, half = false;
  for (const t of run) {
    if (t.kind === 'sadhe') half = true;
    else if (t.kind === 'frac') chunk += t.value;
    else if (t.kind === 'num') { chunk += t.value + (half ? 0.5 : 0); half = false; }
    else if (t.kind === 'mult') {
      if (chunk === 0) chunk = 1;
      if (t.value === 100) chunk *= 100;
      else { total += chunk * t.value; chunk = 0; }
    }
  }
  return Math.round(total + chunk);
}

const JOINERS = new Set(['and', 'aur', 'और']);

/** Returns the amount in text (number) or null. Prefers explicit digits. */
export function parseAmount(text) {
  const t = normalizeDigits(String(text || '').toLowerCase()).replace(/₹/g, ' ');
  const digits = t.match(/\d[\d,]*(?:\.\d+)?/);
  if (digits) {
    const n = parseFloat(digits[0].replace(/,/g, ''));
    return n > 0 ? n : null;
  }
  const toks = t.replace(/[^\p{L}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const runs = [];
  let cur = [];
  const flush = () => { if (cur.length) runs.push(cur); cur = []; };
  toks.forEach((tok, i) => {
    const c = classify(tok);
    // "de do" / "kar do" means "give / do it", not the number two.
    if (c && tok === 'do' && ['de', 'kar', 'le', 'dedo'].includes(toks[i - 1])) return flush();
    if (c) cur.push(c);
    else if (JOINERS.has(tok) && cur.length) { /* keep run open across "and" */ }
    else flush();
  });
  flush();
  const values = runs.map(evaluateRun).filter((n) => n > 0);
  return values.length ? Math.max(...values) : null;
}

/** Amount to a short Hinglish phrase for read-back, e.g. 340 -> "340 rupaye". */
export function amountToSpeech(n) {
  return `${Number(n).toLocaleString('en-IN')} rupaye`;
}

export const _tables = { HINDI_0_99 };
