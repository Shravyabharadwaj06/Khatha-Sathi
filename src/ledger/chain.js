// Hash chain: sealing, canonical serialisation, and verification.
// Every event commits to its predecessor's hash, so changing or removing any earlier event
// invalidates every later hash. That is the whole tamper-evidence story.

import { sha256 } from './sha256.js';

export const GENESIS = '0'.repeat(64);
export const CHAIN_VERSION = 1;

/** Deterministic JSON: object keys sorted at every level, so the same content always hashes the same. */
export function canonicalJSON(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJSON).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJSON(value[k])).join(',') + '}';
}

/** The bytes each event id commits to. `id` and `hash` are outputs, never inputs. */
export function hashInput(ev, prevHash) {
  return canonicalJSON({
    v: CHAIN_VERSION,
    seq: ev.seq,
    type: ev.type,
    at: ev.at,
    actor: ev.actor,
    data: ev.data,
    prev: prevHash
  });
}

export function eventHash(ev, prevHash) {
  return sha256(hashInput(ev, prevHash));
}

export const eventId = (hash) => `evt_${hash.slice(0, 16)}`;

/**
 * Turn validated drafts into sealed, frozen events. Mutates nothing it is given.
 * @param {Array} drafts  [{ type, at, actor, data }]
 * @param {{ seq?: number, prev?: string }} head  last sealed event of the chain
 */
export function seal(drafts, head = {}) {
  let seq = head.seq ? head.seq + 1 : 1;
  let prev = head.prev || GENESIS;
  const out = [];
  for (const draft of drafts) {
    const base = { seq, type: draft.type, at: draft.at, actor: draft.actor, data: draft.data };
    const hash = eventHash(base, prev);
    const event = deepFreeze({ ...base, id: eventId(hash), prev, hash });
    out.push(event);
    prev = hash;
    seq += 1;
  }
  return out;
}

export function headOf(events) {
  const last = events[events.length - 1];
  return last ? { seq: last.seq, prev: last.hash } : { seq: 0, prev: GENESIS };
}

/**
 * Recompute the chain from scratch.
 * @returns {{ok: boolean, checked: number, reason?: string, atSeq?: number, expected?: string, found?: string}}
 */
export function verifyChain(events) {
  let prev = GENESIS;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const expectSeq = i + 1;

    if (!ev || typeof ev !== 'object') {
      return { ok: false, checked: i, reason: 'not an event object', atSeq: expectSeq };
    }
    if (ev.seq !== expectSeq) {
      return { ok: false, checked: i, reason: `sequence gap: expected ${expectSeq}, found ${ev.seq}`, atSeq: expectSeq };
    }
    if (ev.prev !== prev) {
      return { ok: false, checked: i, reason: 'previous hash does not match the preceding event', atSeq: ev.seq, expected: prev, found: ev.prev };
    }
    const expected = eventHash(ev, prev);
    if (ev.hash !== expected) {
      return { ok: false, checked: i, reason: 'event hash does not match its contents (tampered)', atSeq: ev.seq, expected, found: ev.hash };
    }
    if (ev.id !== eventId(ev.hash)) {
      return { ok: false, checked: i, reason: 'event id does not match its hash', atSeq: ev.seq };
    }
    prev = ev.hash;
  }
  return { ok: true, checked: events.length };
}

/** Cheap fingerprint of the whole log, e.g. for a "last verified" badge or a receipt. */
export function chainDigest(events) {
  return sha256(events.map((e) => e.hash).join(''));
}

export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}
