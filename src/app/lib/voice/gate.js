// The confidence gate and the small spoken questions it produces.
// High: read back and save. Medium: ask one specific question. Low: ask to repeat.
// This module is pure so the policy can be tested without a microphone or browser.

import { CONFIDENCE } from '../../../nlu/parse.js';
import { parseAmount } from '../../../nlu/numbers.js';
import { t } from '../i18n.js';
import { rupees } from '../format.js';

export const GATE = {
  high: CONFIDENCE.confirm, // 0.75
  medium: CONFIDENCE.ask    // 0.45
};

export const GATE_LEVELS = ['high', 'medium', 'low'];

function number(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * @param {object} parsed parseEntry() output
 * @param {object} draft  buildDraft() output
 * @returns {{level:'high'|'medium'|'low'|'balance'|'action', code:string,
 *            confidence:number, reason?:string}}
 */
export function gateFor(parsed, draft) {
  const intent = parsed?.intent ?? null;
  const confidence = Number(parsed?.confidence ?? 0);

  if (intent === 'balance') return { level: 'balance', code: 'balance', confidence };
  if (intent === 'undo') return { level: 'action', code: 'undo', confidence };
  if (intent === 'correct') return { level: 'action', code: 'correct', confidence };

  if (!parsed || !intent || intent === 'unknown' || confidence < GATE.medium) {
    return { level: 'low', code: 'repeat', confidence, reason: 'low_confidence' };
  }

  const asks = Array.isArray(parsed.asks) ? parsed.asks : [];
  const options = draft?.amountOptions || [];
  const askCodes = new Set(asks.map((a) => a.code));

  if (askCodes.has('amount_ambiguous') || options.length >= 2) {
    return { level: 'medium', code: 'amount_ambiguous', confidence, options };
  }
  if (draft?.customer?.candidates?.length || askCodes.has('customer_ambiguous')) {
    return {
      level: 'medium',
      code: 'customer_ambiguous',
      confidence,
      candidates: draft?.customer?.candidates || parsed?.customer?.candidates || []
    };
  }
  if (draft?.isNewCustomer) return { level: 'medium', code: 'new_customer', confidence };
  if (draft?.needs?.includes('customer') || askCodes.has('customer_missing')) {
    return { level: 'medium', code: 'customer_missing', confidence };
  }
  if (draft?.needs?.includes('amount') || askCodes.has('amount_missing')) {
    return { level: 'medium', code: 'amount_missing', confidence };
  }
  if (draft?.needs?.includes('intent') || askCodes.has('intent_unknown')) {
    return { level: 'medium', code: 'intent_unknown', confidence };
  }
  if (askCodes.has('amount_mismatch')) return { level: 'medium', code: 'amount_mismatch', confidence, options };
  if (askCodes.has('amount_unverified')) return { level: 'medium', code: 'amount_unverified', confidence };
  if (draft?.type === 'writeoff') return { level: 'medium', code: 'writeoff_reason', confidence };
  if (asks.length || confidence < GATE.high || parsed.action !== 'confirm') {
    return { level: 'medium', code: asks[0]?.code || 'check', confidence };
  }

  return { level: 'high', code: 'save', confidence };
}

function askQuestion(parsed, lang) {
  const asks = Array.isArray(parsed?.asks) ? parsed.asks : [];
  for (const ask of asks) {
    if (ask?.question?.[lang]) return ask.question[lang];
    if (ask?.question?.en) return ask.question.en;
  }
  return '';
}

/**
 * Turn a medium gate into one spoken question and tappable choices.
 * `customers` is used when the name is missing entirely; recent debtors become choices.
 */
export function clarifyFor(gate, parsed, draft, lang, customers = []) {
  const base = { code: gate?.code || 'check', question: '', choices: [] };

  if (gate?.code === 'amount_ambiguous' || gate?.code === 'amount_mismatch') {
    const options = [...new Set((gate.options?.length ? gate.options : draft?.amountOptions || []).map(number).filter(Boolean))].slice(0, 4);
    const a = options[0];
    const b = options[1] || options[0];
    base.question = a
      ? t(lang, 'gate.whichAmount', { a: rupees(a), b: rupees(b) })
      : t(lang, 'gate.amountMissing');
    base.choices = options.map((value) => ({ kind: 'amount', value, label: rupees(value) }));
    return base;
  }

  if (gate?.code === 'amount_missing') {
    base.question = t(lang, 'gate.amountMissing');
    return base;
  }

  if (gate?.code === 'amount_unverified' || gate?.code === 'check') {
    base.question = askQuestion(parsed, lang) || t(lang, 'gate.amountCheck', {
      amount: draft?.amount ? rupees(draft.amount) : '—'
    });
    return base;
  }

  if (gate?.code === 'customer_ambiguous') {
    const names = (gate.candidates || draft?.customer?.candidates || []).slice(0, 4);
    base.question = names.length
      ? t(lang, 'gate.whichCustomer', { names: names.map((c) => c.name).join(' / ') })
      : t(lang, 'gate.customerMissing');
    base.choices = names.map((c) => ({ kind: 'customer', value: c.id, label: c.name }));
    return base;
  }

  if (gate?.code === 'customer_missing') {
    const recent = [...(customers || [])]
      .filter((c) => c?.id && c.name)
      .sort((a, b) => (b.balance || 0) - (a.balance || 0))
      .slice(0, 4);
    base.question = t(lang, 'gate.customerMissing');
    base.choices = recent.map((c) => ({ kind: 'customer', value: c.id, label: c.name }));
    return base;
  }

  if (gate?.code === 'new_customer') {
    const name = draft?.customer?.name || parsed?.customer?.name || '';
    base.question = t(lang, 'gate.newCustomer', { name });
    base.choices = [
      { kind: 'new_customer', value: true, label: t(lang, 'common.yes') },
      { kind: 'new_customer', value: false, label: t(lang, 'common.no') }
    ];
    return base;
  }

  if (gate?.code === 'intent_unknown') {
    base.question = t(lang, 'gate.intentUnknown');
    base.choices = [
      { kind: 'intent', value: 'credit', label: t(lang, 'confirm.credit') },
      { kind: 'intent', value: 'payment', label: t(lang, 'confirm.payment') },
      { kind: 'intent', value: 'balance', label: t(lang, 'voice.balanceTitle') }
    ];
    return base;
  }

  if (gate?.code === 'writeoff_reason') {
    base.question = t(lang, 'gate.reason');
    return base;
  }

  base.question = askQuestion(parsed, lang) || t(lang, 'gate.repeat');
  return base;
}

const CANCEL_WORDS = new Set([
  'nahi', 'nahin', 'nhi', 'no', 'nope', 'cancel', 'undo', 'stop', 'ruko', 'ruk', 'hata',
  'hatao', 'radd', 'mat', 'galat', 'गलत', 'नहीं', 'नही', 'रद्द', 'हटा', 'हटाओ', 'मत', 'बंद',
  'ಇಲ್ಲ', 'ಬೇಡ', 'ರದ್ದು', 'ತಪ್ಪು', 'ನಿಲ್ಲಿಸಿ', 'ಹಟ್ಟು'
]);

const CANCEL_PHRASES = [
  'hata do', 'mat likho', 'no thanks', 'cancel it', 'undo it', 'रद्द करो', 'मत लिखो',
  'ರದ್ದು ಮಾಡಿ', 'ಬೇಡ ಬಿಡಿ'
];

const YES_WORDS = new Set([
  'yes', 'yeah', 'yep', 'haan', 'han', 'ha', 'haa', 'theek', 'thik', 'ok', 'okay', 'sari', 'sare',
  'हाँ', 'हां', 'ठीक', 'ಹೌದು', 'ಸರಿ'
]);

const NO_WORDS = new Set([
  'no', 'nope', 'nahi', 'nahin', 'nhi', 'mat', 'नहीं', 'नही', 'मत', 'ಇಲ್ಲ', 'ಬೇಡ'
]);

function tokensOf(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[.,!?;:।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** True when a short reply accepts the question. */
export function isYesPhrase(text) {
  return tokensOf(text).some((word) => YES_WORDS.has(word));
}

/** True when a short reply declines the question. */
export function isNoPhrase(text) {
  return tokensOf(text).some((word) => NO_WORDS.has(word));
}

/**
 * Map a spoken answer to a clarify choice: yes/no for boolean choices
 * (new-customer confirm), a parsed amount for amount choices, or the
 * spoken customer/label text. Returns null when nothing matches —
 * the caller keeps listening / falls back to the tapped buttons.
 */
export function clarifyChoiceForAnswer(text, choices = []) {
  const value = String(text ?? '').trim();
  if (!value || !choices?.length) return null;
  const yesChoice = choices.find((c) => c.value === true);
  const noChoice = choices.find((c) => c.value === false);
  if (yesChoice && isYesPhrase(value)) return yesChoice;
  if (noChoice && isNoPhrase(value)) return noChoice;
  const amount = parseAmount(value);
  if (amount != null) {
    const byAmount = choices.find((c) => c.kind === 'amount' && Number(c.value) === amount);
    if (byAmount) return byAmount;
  }
  const spoken = tokensOf(value).join(' ');
  return choices.find((c) => {
    const label = tokensOf(c.label || '').join(' ');
    return label && (spoken === label || (label.length >= 3 && spoken.includes(label)));
  }) || null;
}

/** True when a short read-back reply means “cancel that entry”. */
export function isCancelPhrase(text) {
  const value = String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[.,!?;:।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!value) return false;
  const tokens = value.split(' ');
  if (tokens.some((word) => CANCEL_WORDS.has(word))) return true;
  return CANCEL_PHRASES.some((phrase) => value.includes(phrase));
}

/** Spoken read-back sentence for a saved entry. */
export function readbackFor(lang, { type, name, amount }) {
  const key = type === 'payment' ? 'readback.payment' : type === 'writeoff' ? 'readback.writeoff' : 'readback.credit';
  return t(lang, key, { name: name || '', amount: rupees(amount) });
}
