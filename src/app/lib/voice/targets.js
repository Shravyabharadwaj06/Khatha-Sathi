// Resolving “last entry” for spoken corrections and undos. The UI supplies the candidates;
// this module never invents a target from free text alone.

import { TARGETABLE } from '../../../ledger/events.js';

const READBACK_TTL = 45_000;

function undoneIds(events) {
  return new Set(
    (events || [])
      .filter((e) => e.type === 'undo' && e.data?.targetId)
      .map((e) => e.data.targetId)
  );
}

/** Money events that can still be changed, oldest first. */
export function liveTargets(events) {
  const undone = undoneIds(events);
  return (events || []).filter((e) => TARGETABLE.has(e.type) && !undone.has(e.id));
}

export function lastTarget(events) {
  const live = liveTargets(events);
  return live.length ? live[live.length - 1] : null;
}

export function targetById(events, id) {
  if (!id) return null;
  const undone = undoneIds(events);
  return (events || []).find((e) => e.id === id && TARGETABLE.has(e.type) && !undone.has(e.id)) || null;
}

function recentReadback(lastReadback, events) {
  if (!lastReadback?.eventId) return null;
  if (Date.now() - Number(lastReadback.at || 0) > READBACK_TTL) return null;
  return targetById(events, lastReadback.eventId);
}

/**
 * Undo target priority: the entry just read back, then the last live money entry.
 * A spoken “undo” is always about the most recent thing, not a guess among customers.
 */
export function findUndoTarget({ events, lastReadback } = {}) {
  return recentReadback(lastReadback, events) || lastTarget(events);
}

/**
 * Correction target priority: the entry just read back, then an explicit “last” hint,
 * then the most recent live entry. If the phrase names a customer, only use a target
 * belonging to that customer when possible.
 */
export function findCorrectionTarget({ parsed, events, lastReadback } = {}) {
  const candidates = [recentReadback(lastReadback, events)];
  if (parsed?.targetHint === 'last') candidates.push(lastTarget(events));

  const namedId = parsed?.customer?.id || null;
  if (namedId) {
    const forCustomer = liveTargets(events).filter((e) => e.data?.customerId === namedId);
    if (forCustomer.length) candidates.push(forCustomer[forCustomer.length - 1]);
  }
  candidates.push(lastTarget(events));

  return candidates.find(Boolean) || null;
}

/** Build a ledger correction patch from the parsed phrase. Returns null when nothing changes. */
export function buildCorrectionPatch(parsed, target) {
  if (!parsed || !target) return null;
  const patch = {};
  const amount = Number(parsed.amount);
  if (Number.isFinite(amount) && amount > 0 && amount !== target.data?.amount) {
    patch.amount = Math.round(amount);
  }
  if (parsed.customer?.id && parsed.customer.id !== target.data?.customerId) {
    patch.customerId = parsed.customer.id;
  }
  if (parsed.type && ['credit', 'payment'].includes(parsed.type) && parsed.type !== target.type) {
    patch.type = parsed.type;
  }
  return Object.keys(patch).length ? patch : null;
}
