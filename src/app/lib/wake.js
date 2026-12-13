// Browser wake-phrase listener for "Hey Chotu".
//
// This uses the browser's speech recognition service, so it needs the same microphone
// permission as the rest of the app. It is a real wake-phrase listener while the app is
// open, but it is not an offline acoustic wake-word model. See docs/17-chotu-local.md.

import { speechLang } from './i18n.js';

const WAKE_RE = /(?:hey|hay|hi|ok|okay|हे|अरे|ओ|ಹೇ)\s*(?:chotu|cho\s*tu|chootu|चोटू|ಚೋಟು|ಚೊಟು)/i;

export function isWakePhrase(text) {
  return WAKE_RE.test(String(text || '').normalize('NFKC'));
}

export function wakePhraseSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Start a continuous wake-phrase listener. The callback fires once per wake phrase.
 * Returns `{ start, stop, supported }`.
 */
export function createWakePhraseListener({ language = 'hi', onWake, onStatus, onError } = {}) {
  const supported = wakePhraseSupported();
  let recognizer = null;
  let stopped = false;
  let fired = false;
  let restartTimer = null;

  const start = () => {
    if (!supported || stopped) return false;
    fired = false;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    try {
      recognizer = new Recognition();
    } catch {
      onError?.('unsupported');
      return false;
    }
    recognizer.lang = speechLang(language);
    recognizer.continuous = true;
    recognizer.interimResults = true;
    recognizer.maxAlternatives = 1;

    recognizer.onstart = () => onStatus?.('listening');
    recognizer.onresult = (event) => {
      if (fired) return;
      let text = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        text += ` ${event.results[i][0]?.transcript || ''}`;
      }
      if (isWakePhrase(text)) {
        fired = true;
        onStatus?.('woken');
        try { recognizer?.stop(); } catch { /* ignore */ }
        onWake?.(text.trim());
      }
    };
    recognizer.onerror = (event) => {
      const error = event?.error || 'unknown';
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        stopped = true;
        onStatus?.('blocked');
        onError?.(error);
      } else if (error !== 'no-speech' && error !== 'aborted') {
        onError?.(error);
      }
    };
    recognizer.onend = () => {
      recognizer = null;
      if (stopped || fired) {
        onStatus?.('stopped');
        return;
      }
      clearTimeout(restartTimer);
      restartTimer = setTimeout(start, 450);
    };

    try {
      recognizer.start();
      return true;
    } catch {
      onError?.('start-failed');
      return false;
    }
  };

  const stop = () => {
    stopped = true;
    clearTimeout(restartTimer);
    restartTimer = null;
    try { recognizer?.abort(); } catch { /* ignore */ }
    recognizer = null;
  };

  return { start, stop, supported };
}
