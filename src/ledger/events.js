// Event types and validation. An event is a fact that happened; it is never edited.
// Corrections and undos are themselves events that point at the original.

export const MONEY_TYPES = ['credit', 'payment', 'writeoff'];
export const META_TYPES = ['promise', 'message'];
export const ALL_TYPES = [...MONEY_TYPES, 'correction', 'undo', 'dispute', 'resolve', ...META_TYPES];

export const TYPE_LABEL = {
  credit: 'Udhaar',
  payment: 'Payment',
  writeoff: 'Write-off',
  correction: 'Correction',
  undo: 'Undo',
  dispute: 'Dispute',
  resolve: 'Resolve',
  promise: 'Promise',
  message: 'Message'
};

/** Effects events *can* be corrected or undone. A correction of a correction is rejected. */
export const TARGETABLE = new Set(MONEY_TYPES);

export class LedgerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LedgerError';
    this.code = code;
  }
}

const isInt = (n) => Number.isInteger(n);
const isAmount = (n) => isInt(n) && n > 0 && n <= 10_000_000;
const isId = (s) => typeof s === 'string' && s.length > 0 && s.length <= 64;

function need(cond, code, msg) {
  if (!cond) throw new LedgerError(code, msg);
}

/**
 * Build an unsealed event. Sealing (seq/prev/hash) happens in the chain layer.
 * @param {string} type
 * @param {object} data
 * @param {{at?: number, actor?: string}} opts
 */
export function makeEvent(type, data, { at = Date.now(), actor = 'owner' } = {}) {
  need(ALL_TYPES.includes(type), 'BAD_TYPE', `Unknown event type "${type}"`);
  need(typeof actor === 'string' && actor.length > 0, 'BAD_ACTOR', 'actor is required');
  const clean = validateData(type, data || {});
  return { type, at, actor, data: clean };
}

export function validateData(type, data) {
  switch (type) {
    case 'credit':
    case 'payment':
    case 'writeoff': {
      need(isId(data.customerId), 'NO_CUSTOMER', `${type}: customerId is required`);
      need(isAmount(data.amount), 'BAD_AMOUNT', `${type}: amount must be a whole rupee value ≥ 1 (got ${data.amount})`);
      if (type === 'writeoff') {
        need(typeof data.reason === 'string' && data.reason.trim().length >= 3, 'NO_REASON', 'writeoff: a reason is required');
      }
      const out = { customerId: data.customerId, amount: data.amount };
      if (data.note) out.note = String(data.note).slice(0, 120);
      if (data.transcript) out.transcript = String(data.transcript).slice(0, 300);
      if (data.source) out.source = String(data.source).slice(0, 40);
      if (data.method) out.method = String(data.method).slice(0, 30).toLowerCase();
      if (data.externalRef) out.externalRef = String(data.externalRef).slice(0, 80);
      if (data.items && Array.isArray(data.items)) out.items = data.items.slice(0, 20).map((i) => String(i).slice(0, 40));
      if (type === 'writeoff') out.reason = String(data.reason).trim().slice(0, 200);
      return out;
    }
    case 'correction': {
      need(isId(data.targetId), 'NO_TARGET', 'correction: targetId is required');
      need(typeof data.reason === 'string' && data.reason.trim().length >= 3, 'NO_REASON', 'correction: a reason is required');
      const patch = {};
      if (data.patch && data.patch.amount !== undefined) {
        need(isAmount(data.patch.amount), 'BAD_AMOUNT', 'correction: patch.amount must be a whole rupee value ≥ 1');
        patch.amount = data.patch.amount;
      }
      if (data.patch && data.patch.customerId !== undefined) {
        need(isId(data.patch.customerId), 'NO_CUSTOMER', 'correction: patch.customerId is required');
        patch.customerId = data.patch.customerId;
      }
      if (data.patch && data.patch.type !== undefined) {
        need(['credit', 'payment'].includes(data.patch.type), 'BAD_TYPE', 'correction: patch.type must be credit or payment');
        patch.type = data.patch.type;
      }
      need(Object.keys(patch).length > 0, 'EMPTY_PATCH', 'correction: nothing to change');
      return { targetId: data.targetId, patch, reason: String(data.reason).trim().slice(0, 200) };
    }
    case 'undo': {
      need(isId(data.targetId), 'NO_TARGET', 'undo: targetId is required');
      const out = { targetId: data.targetId };
      if (data.reason) out.reason = String(data.reason).slice(0, 200);
      return out;
    }
    case 'promise': {
      need(isId(data.customerId), 'NO_CUSTOMER', 'promise: customerId is required');
      need(isAmount(data.amount), 'BAD_AMOUNT', 'promise: amount must be a whole rupee value ≥ 1');
      need(isInt(data.dueAt), 'BAD_DUE', 'promise: dueAt (epoch ms) is required');
      return { customerId: data.customerId, amount: data.amount, dueAt: data.dueAt };
    }
    case 'dispute': {
      need(isId(data.targetId), 'NO_TARGET', 'dispute: targetId is required');
      const out = { targetId: data.targetId };
      if (data.reason !== undefined) out.reason = String(data.reason ?? '').trim().slice(0, 200);
      if (data.source !== undefined) out.source = String(data.source ?? '').slice(0, 40);
      if (data.channel !== undefined) out.channel = String(data.channel ?? '').slice(0, 40);
      return out;
    }
    case 'resolve': {
      need(isId(data.targetId), 'NO_TARGET', 'resolve: targetId is required');
      const action = ['confirm', 'dismiss'].includes(data.action) ? data.action : 'confirm';
      return { targetId: data.targetId, action };
    }
    case 'message': {
      need(isId(data.customerId), 'NO_CUSTOMER', 'message: customerId is required');
      need(['whatsapp', 'sms', 'print', 'call'].includes(data.channel), 'BAD_CHANNEL', 'message: channel must be whatsapp, sms, print or call');
      need(typeof data.body === 'string' && data.body.trim().length > 0, 'NO_BODY', 'message: body is required');
      return {
        customerId: data.customerId,
        channel: data.channel,
        body: String(data.body).slice(0, 500),
        status: ['queued', 'sent', 'failed', 'blocked'].includes(data.status) ? data.status : 'queued',
        ...(data.source ? { source: String(data.source).slice(0, 40) } : {}),
        ...(data.purpose ? { purpose: String(data.purpose).slice(0, 40) } : {}),
        ...(data.tone ? { tone: String(data.tone).slice(0, 20) } : {}),
        ...(data.promiseId ? { promiseId: String(data.promiseId).slice(0, 80) } : {}),
        ...(data.externalRef ? { externalRef: String(data.externalRef).slice(0, 80) } : {})
      };
    }
    default:
      throw new LedgerError('BAD_TYPE', `Unknown event type "${type}"`);
  }
}

/** Signed effect of an effect-event on its customer's balance. */
export function signedEffect(ev) {
  if (ev.type === 'credit') return ev.data.amount;
  if (ev.type === 'payment') return -ev.data.amount;
  if (ev.type === 'writeoff') return -ev.data.amount;
  return 0;
}
