// Voice entry point. Chooses Gnani streaming ASR when a relay is configured, otherwise the
// browser's Web Speech API. TTS is delegated to the cached Gnani/browser module.

import { speechLang } from './i18n.js';
import { gnaniConfigured, voiceRuntime } from './voice/config.js';
import { createGnaniRecognizer } from './voice/gnani.js';
import { speak, speakText, stopSpeaking, synthesisSupport as ttsSupport, warmPhrases, clearSpeechCache } from './voice/tts.js';

export { speak, speakText, stopSpeaking, warmPhrases, clearSpeechCache };

export function browserRecognitionSupport() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function speechRecognitionSupport() {
  const mic = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  return Boolean(gnaniConfigured() ? mic : browserRecognitionSupport());
}

export function synthesisSupport() {
  return ttsSupport();
}

export function voiceStatus() {
  return {
    ...voiceRuntime(),
    browserSTT: browserRecognitionSupport(),
    browserTTS: typeof window !== 'undefined' && 'speechSynthesis' in window,
    stt: gnaniConfigured() ? 'gnani' : 'browser',
    tts: ttsSupport() ? (gnaniConfigured() ? 'gnani' : 'browser') : 'none'
  };
}

/** Browser Web Speech recognizer. Hot words are a Gnani feature; this provider ignores them. */
function createBrowserRecognizer({ lang = 'hi', onInterim, onFinal, onEnd, onError } = {}) {
  if (!browserRecognitionSupport()) return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  let finalText = '';
  let aborted = false;
  let ended = false;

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
    onError?.(event?.error || 'unknown');
  };

  rec.onend = () => {
    if (aborted || ended) return;
    ended = true;
    const value = finalText.trim();
    onFinal?.(value);
    onEnd?.(value);
  };

  return {
    provider: 'browser',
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
      try { rec.stop(); } catch { /* already stopped */ }
    },
    abort() {
      aborted = true;
      try { rec.abort(); } catch { /* already stopped */ }
    }
  };
}

/**
 * Start one recognition session. `hotwords` are forwarded to Gnani as keyterms.
 * Returns a handle or null when neither provider can listen.
 */
export function createRecognizer({ lang = 'hi', hotwords = [], ...callbacks } = {}) {
  if (gnaniConfigured()) {
    const gnani = createGnaniRecognizer({ lang, hotwords, ...callbacks });
    if (gnani) return gnani;
  }
  return createBrowserRecognizer({ lang, ...callbacks });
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
