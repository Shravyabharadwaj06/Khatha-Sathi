// Voice layer. Browser Web Speech API works with no keys. A cloud engine (e.g. Gnani)
// would need VITE_GNANI_API_KEY; without it the UI shows a "key not set" message
// and keeps working through browser voice or typed commands.

export const LANGS = { English: 'en-IN', 'हिंदी': 'hi-IN', 'ಕನ್ನಡ': 'kn-IN' };

export function voiceStatus() {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const cloudKey = (import.meta.env?.VITE_GNANI_API_KEY || '').trim();
  return {
    browserSTT: Boolean(SR),
    browserTTS: typeof window !== 'undefined' && 'speechSynthesis' in window,
    cloudKeySet: Boolean(cloudKey),
    message: cloudKey
      ? 'Cloud voice key found (cloud engine not connected in this prototype). Using browser voice.'
      : 'Cloud voice key not set. Using browser voice or typed commands.',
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
