// Shop preferences. Kept in localStorage separately from the ledger so the hash chain
// never has to know about UI state.

import { sha256 } from '../../ledger/sha256.js';

export const SETTINGS_KEY = 'ks-settings-v1';

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  language: 'hi',
  shopName: '',
  pinHash: null,
  onboarded: false,
  tutorialDone: false,
  micGranted: false,
  largeText: false,
  hotWords: [],
  consentLog: []
});

const isBrowser = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export function loadSettings(storage = isBrowser ? window.localStorage : null) {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed, version: 1 };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage = isBrowser ? window.localStorage : null) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, ...settings, version: 1 }));
    return true;
  } catch {
    return false;
  }
}

/** A short PIN is hashed, never stored. The salt makes the stored value specific to this app. */
export function hashPin(pin) {
  return sha256(`khatha-sathi:pin:${String(pin ?? '')}`);
}

export function isPinSet(settings) {
  return typeof settings?.pinHash === 'string' && settings.pinHash.length === 64;
}

export function verifyPin(pin, settings) {
  if (!isPinSet(settings)) return true;
  return hashPin(pin) === settings.pinHash;
}

export function resetSettings(storage = isBrowser ? window.localStorage : null) {
  try {
    storage?.removeItem(SETTINGS_KEY);
    return true;
  } catch {
    return false;
  }
}
