// Browser speech, behind one small interface. The app always has a typed fallback,
// so a missing Web Speech API is a downgrade, never a dead end.

import { speechLang } from './i18n.js';

export function speechRecognitionSupport() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function synthesisSupport() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Turn a live recognizer into a stop() handle, or null when the browser cannot listen. */
export function createRecognizer({ lang = 'hi', onInterim, onFinal, onEnd, onError } = {}) {
  if (!speechRecognitionSupport()) return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  let finalText = '';
  let stopped = false;

  rec.lang = speechLang(lang);
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript || '';
      if (result.isFinal) finalText = `${finalText} ${text}`.trim();
      else interim += text;
    }
    onInterim?.(`${finalText} ${interim}`.trim());
  };

  rec.onerror = (event) => {
    const code = event?.error || 'unknown';
    onError?.(code);
  };

  rec.onend = () => {
    if (stopped) return;
    onFinal?.(finalText.trim());
    onEnd?.(finalText.trim());
  };

  return {
    start() {
      try {
        rec.start();
        return true;
      } catch {
        onError?.('start-failed');
        return false;
      }
    },
    stop() {
      stopped = false;
      try { rec.stop(); } catch { /* already stopped */ }
    },
    abort() {
      stopped = true;
      try { rec.abort(); } catch { /* already stopped */ }
    }
  };
}

/** Ask for the microphone once, then release it. Resolves to 'granted' | 'denied' | 'unsupported'. */
export async function requestMicPermission() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'unsupported';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    return 'granted';
  } catch {
    return 'denied';
  }
}

export function speak(text, lang = 'hi') {
  if (!synthesisSupport() || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = speechLang(lang);
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}
