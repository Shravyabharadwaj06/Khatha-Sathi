// Spoken replies: Gnani TTS through the relay when configured, browser speech otherwise.
// Repeated prompts (read-backs, "say nahi", balance answers) are cached by language + text,
// so the second time costs no network and starts immediately.

import { speechLang } from '../i18n.js';
import { gnaniConfigured, gnaniTtsUrl, gnaniTtsVoice, gnaniTtsModel } from './config.js';

const MAX_CACHE = 80;
const phraseCache = new Map(); // key -> { url, provider, text, lang, createdAt }

let currentAudio = null;
let currentSource = null;
let currentSeq = 0;

// Browsers reject HTMLAudioElement.play() that happens seconds after a tap
// (no transient activation left), which silently swallowed spoken replies.
// Unlocking one shared AudioContext inside a user gesture (mic tap) lets
// later replies play through it without a fresh gesture.
let audioCtx = null;

export function unlockAudio() {
  if (typeof window === 'undefined') return false;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function playDecoded(arrayBuffer) {
  if (!audioCtx || audioCtx.state !== 'running') return Promise.resolve(null);
  return audioCtx.decodeAudioData(arrayBuffer.slice(0)).then((decoded) => new Promise((resolve) => {
    let done = false;
    const finish = (ok, ended) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ok, ended });
    };
    const src = audioCtx.createBufferSource();
    src.buffer = decoded;
    currentSource = src;
    src.onended = () => finish(true, true);
    src.connect(audioCtx.destination);
    const timer = setTimeout(() => finish(true, false), 10000);
    try { src.start(); } catch { finish(false, false); }
  })).catch(() => null);
}

/** The shared context if running; browsers (Safari especially) suspend it
 *  when the tab loses focus, so try one resume before giving up on it. */
async function runningContext() {
  if (!audioCtx) return null;
  if (audioCtx.state === 'running') return audioCtx;
  try { await audioCtx.resume(); } catch { /* needs a fresh gesture; caller falls back */ }
  return audioCtx.state === 'running' ? audioCtx : null;
}

/** Play a TTS blob through the unlocked context when possible; media element otherwise. */
export async function playAudioBlob(blob) {
  if (!blob) return { ok: false, ended: false };
  if (await runningContext()) {
    try {
      const played = await playDecoded(await blob.arrayBuffer());
      if (played) return played;
    } catch { /* fall through to the media element */ }
  }
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || typeof URL === 'undefined') {
    return { ok: false, ended: false };
  }
  const url = URL.createObjectURL(blob);
  const played = await playAudioElement(url);
  try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  return played;
}

function cacheKey(lang, text) {
  return `${lang}:${String(text ?? '').trim()}`;
}

export function getCachedPhrase(lang, text) {
  const key = cacheKey(lang, text);
  const hit = phraseCache.get(key);
  if (!hit) return null;
  // LRU: re-insert so the newest entries are at the end.
  phraseCache.delete(key);
  phraseCache.set(key, hit);
  return hit;
}

export function putCachedPhrase(lang, text, entry) {
  const key = cacheKey(lang, text);
  const existing = phraseCache.get(key);
  if (existing && existing.url && existing.url !== entry?.url && typeof URL !== 'undefined' && URL.revokeObjectURL) {
    URL.revokeObjectURL(existing.url);
  }
  phraseCache.delete(key);
  phraseCache.set(key, { text, lang, createdAt: Date.now(), ...entry });
  while (phraseCache.size > MAX_CACHE) {
    const [oldKey, old] = phraseCache.entries().next().value;
    phraseCache.delete(oldKey);
    if (old?.url && typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(old.url);
  }
  return phraseCache.get(key);
}

export function clearSpeechCache() {
  for (const entry of phraseCache.values()) {
    if (entry?.url && typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(entry.url);
  }
  phraseCache.clear();
}

export function speechCacheSize() {
  return phraseCache.size;
}

export function speechCacheKeys() {
  return [...phraseCache.keys()];
}

function browserSynthesis() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

function playAudio(url) {
  if (audioCtx && typeof fetch !== 'undefined') {
    return runningContext().then((ctx) => (ctx
      ? fetch(url)
        .then((r) => r.arrayBuffer())
        .then((buf) => playDecoded(buf))
        .then((played) => played || playAudioElement(url))
        .catch(() => playAudioElement(url))
      : playAudioElement(url)));
  }
  return playAudioElement(url);
}

function playAudioElement(url) {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return Promise.resolve({ ok: false, ended: false });
  }
  return new Promise((resolve) => {
    let done = false;
    let timer = null;
    const finish = (ok, ended) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve({ ok, ended });
    };
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => finish(true, true);
    audio.onerror = () => finish(false, false);
    // A hung audio element must not leave the UI waiting forever. If we time out we report
    // ended:false so the caller does not start a cancel listener that could hear itself.
    timer = setTimeout(() => finish(true, false), 10000);
    audio.play().catch(() => finish(false, false));
  });
}

function browserSpeak(text, lang) {
  if (!browserSynthesis() || !text) return Promise.resolve({ ok: false, ended: true });
  return new Promise((resolve) => {
    let done = false;
    let timer = null;
    const finish = (ok, ended) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve({ ok, ended });
    };
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = speechLang(lang);
      utter.rate = 0.95;
      utter.onend = () => finish(true, true);
      utter.onerror = () => finish(false, true);
      // Some browsers (notably headless) never fire onend. Time out but mark ended:false.
      timer = setTimeout(() => finish(true, false), 10000);
      window.speechSynthesis.speak(utter);
    } catch {
      finish(false, true);
    }
  });
}

async function synthesizeGnani(text, lang) {
  if (!gnaniConfigured()) return null;
  const key = cacheKey(lang, text);
  const hit = getCachedPhrase(lang, text);
  if (hit?.url) return hit;

  try {
    const response = await fetch(gnaniTtsUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language: speechLang(lang),
        voice: gnaniTtsVoice(),
        model: gnaniTtsModel(),
        audio_config: { sample_rate: 48000, container: 'mp3', bitrate: '128k' }
      })
    });
    if (!response.ok) throw new Error(`tts ${response.status}`);
    const blob = await response.blob();
    if (!blob.size) throw new Error('tts empty');
    const url = URL.createObjectURL(blob);
    return putCachedPhrase(lang, text, { url, provider: 'gnani' });
  } catch {
    // A dead relay should degrade to browser speech, not break the entry flow.
    return { url: null, provider: 'browser', failed: true, key };
  }
}

/**
 * Speak text. Resolves with { ok, ended, provider }.
 * `ended` is false when the browser never reported completion (we refuse to start the
 * read-back cancel listener in that case, so the assistant cannot hear its own words).
 */
export async function speakText(text, lang = 'hi') {
  const value = String(text ?? '').trim();
  if (!value) return { ok: false, ended: false, provider: 'none' };
  stopSpeaking();
  const seq = currentSeq;

  const gnani = await synthesizeGnani(value, lang);
  if (seq !== currentSeq) return { ok: false, ended: false, provider: 'cancelled' };
  if (gnani?.url) {
    const played = await playAudio(gnani.url);
    if (seq !== currentSeq) return { ok: false, ended: false, provider: 'cancelled' };
    if (played.ok) return { ...played, provider: 'gnani' };
    // Audio playback failed (autoplay, codec). Use browser TTS instead.
  }

  const spoken = await browserSpeak(value, lang);
  return { ...spoken, provider: 'browser' };
}

/** Compatibility wrapper used by onboarding. Fire-and-forget, returns true if a voice exists. */
export function speak(text, lang = 'hi') {
  const can = gnaniConfigured() || browserSynthesis();
  if (!can) return false;
  speakText(text, lang).catch(() => {});
  return true;
}

export function stopSpeaking() {
  currentSeq += 1;
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  if (currentSource) {
    try { currentSource.stop(); } catch { /* ignore */ }
    currentSource = null;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch { /* ignore */ }
    currentAudio = null;
  }
}

/** Pre-synthesize prompts in the background. No-op without Gnani; failures are silent. */
export async function warmPhrases(texts, lang = 'hi') {
  if (!gnaniConfigured()) return 0;
  const unique = [...new Set((texts || []).map((t) => String(t ?? '').trim()).filter(Boolean))];
  let ready = 0;
  await Promise.all(unique.map(async (text) => {
    if (getCachedPhrase(lang, text)?.url) { ready += 1; return; }
    const entry = await synthesizeGnani(text, lang);
    if (entry?.url) ready += 1;
  }));
  return ready;
}

export function synthesisSupport() {
  return gnaniConfigured() || browserSynthesis();
}
