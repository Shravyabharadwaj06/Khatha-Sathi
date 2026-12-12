// Voice runtime configuration. Browser speech is always available; Gnani is enabled by
// pointing the app at a small relay that holds the API key (a browser cannot set the
// Gnani auth header safely). Nothing here reads a secret from VITE_*.

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

const trimSlash = (value) => String(value ?? '').trim().replace(/\/+$/, '');

/** Base URL of the voice relay, e.g. http://localhost:8787 or https://voice.example.com. */
export function relayBase() {
  return trimSlash(env.VITE_GNANI_RELAY_URL);
}

export function gnaniConfigured() {
  return Boolean(relayBase());
}

export function gnaniModel() {
  return String(env.VITE_GNANI_MODEL || 'prisma-v3.0');
}

export function gnaniTtsVoice() {
  return String(env.VITE_GNANI_VOICE || 'Shivani');
}

export function gnaniTtsModel() {
  return String(env.VITE_GNANI_TTS_MODEL || 'timbre-v3.0');
}

/** WebSocket URL for streaming STT through the relay. Query params describe the session. */
export function gnaniSttUrl({ languageCode = 'hi-IN', hotwords = [] } = {}) {
  const base = relayBase();
  if (!base) return '';
  const wsBase = base.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
  const url = new URL(`${wsBase}/stt`);
  url.searchParams.set('language_code', languageCode);
  url.searchParams.set('model', gnaniModel());
  url.searchParams.set('sample_rate', '16000');
  if (hotwords.length) url.searchParams.set('keyterms', JSON.stringify(hotwords.slice(0, 200)));
  return url.toString();
}

export function gnaniTtsUrl() {
  const base = relayBase();
  return base ? `${base}/tts` : '';
}

export function voiceRuntime() {
  return {
    relay: relayBase() || null,
    provider: gnaniConfigured() ? 'gnani' : 'browser',
    model: gnaniModel(),
    ttsModel: gnaniTtsModel(),
    voice: gnaniTtsVoice()
  };
}
