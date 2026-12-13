// Voice layer. Browser Web Speech API works with no keys. Cloud speech must go
// through the server-side relay in `scripts/voice-relay.mjs`; API keys are never
// read from browser `VITE_*` variables.

export const LANGS = { English: 'en-IN', 'हिंदी': 'hi-IN', 'ಕನ್ನಡ': 'kn-IN' };

export function voiceStatus() {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  return {
    browserSTT: Boolean(SR),
    browserTTS: typeof window !== 'undefined' && 'speechSynthesis' in window,
    // Compatibility flag for the legacy prototype UI. The browser never holds a
    // cloud key; cloud speech is available only when a relay URL is configured
    // in the shipped app (`src/app/lib/voice/config.js`).
    cloudKeySet: false,
    message: 'Cloud voice runs through the server-side relay. Using browser voice or typed commands.',
  };
}

/** Starts one recognition session. Returns a stop() function, or null if unsupported. */
export function listen(langName, { onResult, onError, onEnd }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const rec = new SR();
  rec.lang = LANGS[langName] || 'en-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  rec.onresult = (e) => onResult(Array.from(e.results[0]).map((a) => a.transcript));
  rec.onerror = (e) => onError?.(e.error);
  rec.onend = () => onEnd?.();
  rec.start();
  return () => { try { rec.stop(); } catch { /* already stopped */ } };
}

export function speak(text, langName = 'हिंदी') {
  if (!('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANGS[langName] || 'hi-IN';
  window.speechSynthesis.speak(u);
  return true;
}
