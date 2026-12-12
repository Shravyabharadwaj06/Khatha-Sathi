// Strict schema for the LLM's JSON. If it does not match, we retry once with the errors,
// then ask the shopkeeper. Nothing unvalidated ever reaches the ledger.
//
// Required keys (exactly these, no extras):
//   intent, customer, amount, type, date, items, confidence
// Optional:
//   entries (bulk), note, targetHint

export const INTENTS = ['add', 'repay', 'writeoff', 'balance', 'correct', 'undo', 'unknown'];
export const TYPES = ['credit', 'payment', 'writeoff', 'correction', 'undo', null];

const REQUIRED = ['intent', 'customer', 'amount', 'type', 'date', 'items', 'confidence'];
const ALLOWED = new Set([...REQUIRED, 'entries', 'note', 'targetHint']);

const INTENT_TYPE = {
  add: 'credit',
  repay: 'payment',
  writeoff: 'writeoff',
  correct: 'correction',
  undo: 'undo',
  balance: null,
  unknown: null
};

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function validateEntry(value, { allowEntries }) {
  const errors = [];
  if (!isPlainObject(value)) return { errors: ['output must be a single JSON object'] };

  for (const key of REQUIRED) {
    if (!(key in value)) errors.push(`missing "${key}"`);
  }
  for (const key of Object.keys(value)) {
    if (!ALLOWED.has(key)) errors.push(`unexpected key "${key}"`);
  }

  if ('intent' in value && !INTENTS.includes(value.intent)) {
    errors.push(`intent must be one of ${INTENTS.join(', ')}`);
  }
  if ('customer' in value && value.customer !== null && (typeof value.customer !== 'string' || !value.customer.trim())) {
    errors.push('customer must be a non-empty string or null');
  }
  if ('amount' in value && value.amount !== null) {
    if (!Number.isInteger(value.amount) || value.amount <= 0 || value.amount > 10_000_000) {
      errors.push('amount must be a whole rupee integer between 1 and 1,00,00,000, or null');
    }
  }
  if ('type' in value && !TYPES.includes(value.type)) {
    errors.push(`type must be one of credit, payment, writeoff, correction, undo, null`);
  }
  if ('intent' in value && 'type' in value && INTENT_TYPE[value.intent] !== undefined) {
    const expected = INTENT_TYPE[value.intent];
    if (value.type !== expected) errors.push(`type must be "${expected}" for intent "${value.intent}"`);
  }
  if ('date' in value && value.date !== null) {
    if (typeof value.date !== 'string' || Number.isNaN(Date.parse(value.date))) {
      errors.push('date must be an ISO date string or null');
    }
  }
  if ('items' in value) {
    if (!Array.isArray(value.items) || value.items.some((i) => typeof i !== 'string')) {
      errors.push('items must be an array of strings');
    } else if (value.items.length > 20) {
      errors.push('items must contain at most 20 entries');
    }
  }
  if ('confidence' in value) {
    if (typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1) {
      errors.push('confidence must be a number between 0 and 1');
    }
  }
  if ('targetHint' in value && value.targetHint !== null && typeof value.targetHint !== 'string') {
    errors.push('targetHint must be a string or null');
  }

  if (allowEntries && 'entries' in value) {
    if (!Array.isArray(value.entries) || value.entries.length === 0) {
      errors.push('entries must be a non-empty array');
    } else {
      value.entries.forEach((entry, i) => {
        const sub = validateEntry(entry, { allowEntries: false });
        sub.errors.forEach((e) => errors.push(`entries[${i}]: ${e}`));
      });
    }
  }

  return { errors, value };
}

/**
 * @returns {{ok: boolean, errors: string[], value?: object}}
 */
export function validateLLMOutput(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return { ok: false, errors: ['output is not valid JSON'] }; }
  }
  const { errors } = validateEntry(value, { allowEntries: true });
  if (errors.length) return { ok: false, errors };
  return { ok: true, errors: [], value: normalize(value) };
}

function normalize(value) {
  return {
    intent: value.intent,
    customer: value.customer === null ? null : value.customer.trim(),
    amount: value.amount ?? null,
    type: value.type ?? null,
    date: value.date ?? null,
    items: (value.items || []).map((i) => String(i).trim()).filter(Boolean),
    confidence: value.confidence,
    note: value.note ? String(value.note).slice(0, 120) : undefined,
    targetHint: value.targetHint ?? null,
    ...(value.entries ? {
      entries: value.entries.map((e) => ({
        intent: e.intent,
        customer: e.customer === null ? null : e.customer.trim(),
        amount: e.amount ?? null,
        type: e.type ?? null,
        date: e.date ?? null,
        items: (e.items || []).map((i) => String(i).trim()).filter(Boolean),
        confidence: e.confidence,
        note: e.note ? String(e.note).slice(0, 120) : undefined
      }))
    } : {})
  };
}

/** The JSON contract given to the model, as text (kept in one place). */
export const JSON_CONTRACT = `Return ONE JSON object, nothing else:
{
  "intent": "add" | "repay" | "writeoff" | "balance" | "correct" | "undo" | "unknown",
  "customer": string | null,
  "amount": integer | null,
  "type": "credit" | "payment" | "writeoff" | "correction" | "undo" | null,
  "date": "YYYY-MM-DD" | null,
  "items": string[],
  "confidence": number between 0 and 1,
  "note": string (optional),
  "targetHint": string (optional, for correct/undo),
  "entries": [ { "intent", "customer", "amount", "type", "date", "items", "confidence" } ] (optional, bulk)
}
Rules:
- amount is whole rupees, never a sentence, never arithmetic. Copy the number the shopkeeper said.
- intent "add" => type "credit"; "repay" => type "payment"; "writeoff" => type "writeoff";
  "correct" => type "correction"; "undo" => type "undo"; "balance"/"unknown" => type null.
- customer must be exactly one name from the provided list, or the spoken name if it is new.
- date is null unless the shopkeeper said a day.
- no markdown, no code fences, no comments, no extra keys.`;
