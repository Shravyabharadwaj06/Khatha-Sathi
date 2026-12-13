// Tiny local voice relay for Gnani. The browser can neither set Gnani's auth header nor
// open the vendor WebSocket directly, so this process holds the key and forwards bytes.
//
//   GNANI_API_KEY=... npm run voice:relay
//   VITE_GNANI_RELAY_URL=http://localhost:8787 npm run dev
//
// Endpoints:
//   WS  /stt?language_code=hi-IN&model=prisma-v3.0&keyterms=[...]
//   POST /tts   { text, language, voice, model, audio_config }
//   GET  /health
//
// This is intentionally small and auditable. It is not a multi-tenant service: add your own
// auth/rate limits before exposing it publicly.

import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.VOICE_RELAY_PORT || 8787);
const GNANI_KEY = String(process.env.GNANI_API_KEY || '').trim();
const GROQ_KEY = String(process.env.GROQ_API_KEY || '').trim();
const GROQ_MODEL = String(process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();
const GNANI_STT_MODEL = String(process.env.GNANI_STT_MODEL || 'prisma-v3.0').trim();
const GNANI_TTS_MODEL = String(process.env.GNANI_TTS_MODEL || 'timbre-v3.0').trim();
const GNANI_TTS_VOICE = String(process.env.GNANI_TTS_VOICE || 'Shivani').trim();
const STT_URL = 'wss://api.vachana.ai/stt/v3/stream';
const TTS_URL = 'https://api.vachana.ai/api/v1/tts/inference';
const LANGUAGES = new Set(['hi-IN', 'kn-IN', 'en-IN', 'indic-auto']);

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function asciiJson(value) {
  return String(value).replace(/[^\x00-\x7f]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function readBody(req, limit = 32_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  cors(res);
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  if (url.pathname === '/' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      service: 'Khatha-Sathi voice relay (backend only — no web page here)',
      gnaniConfigured: Boolean(GNANI_KEY),
      hint: 'Open the app at http://localhost:3000 — this relay only forwards voice to Gnani.',
      endpoints: { health: '/health', tts: 'POST /tts', stt: 'WS /stt' }
    }));
    return;
  }

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      configured: Boolean(GNANI_KEY),
      providers: {
        gnani: Boolean(GNANI_KEY),
        groq: Boolean(GROQ_KEY)
      },
      models: {
        groq: GROQ_MODEL,
        gnaniStt: GNANI_STT_MODEL,
        gnaniTts: GNANI_TTS_MODEL,
        gnaniTtsVoice: GNANI_TTS_VOICE
      }
    }));
    return;
  }

  if (url.pathname === '/tts' && req.method === 'POST') {
    if (!GNANI_KEY) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'GNANI_API_KEY is not set' }));
      return;
    }
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw || '{}');
      if (!payload.text || String(payload.text).length > 2048) throw new Error('bad text');
      const upstream = await fetch(TTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key-ID': GNANI_KEY
        },
        body: JSON.stringify({
          text: String(payload.text),
          voice: GNANI_TTS_VOICE,
          model: GNANI_TTS_MODEL,
          language: payload.language || 'hi-IN',
          audio_config: payload.audio_config || { sample_rate: 48000, container: 'mp3', bitrate: '128k' }
        })
      });
      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => '');
        res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'tts failed', detail: detail.slice(0, 300) }));
        return;
      }
      const audio = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
        'Content-Length': audio.length,
        'Cache-Control': 'no-store'
      });
      res.end(audio);
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err?.message || err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (url.pathname !== '/stt') {
    socket.destroy();
    return;
  }
  if (!GNANI_KEY) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
    return;
  }

  const language = url.searchParams.get('language_code') || 'hi-IN';
  const model = GNANI_STT_MODEL;
  const keyterms = url.searchParams.get('keyterms') || '';
  if (!LANGUAGES.has(language)) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const headers = {
    'x-api-key-id': GNANI_KEY,
    model,
    language_code: language,
    'x-sample-rate': '16000',
    format: 'transcribe',
    'x-idle-timeout-sec': '20',
    'x-vad-threshold': '0.5',
    'x-min-silence-ms': '500'
  };
  if (keyterms) headers.keyterms = asciiJson(keyterms);

  wss.handleUpgrade(req, socket, head, (browser) => {
    const upstream = new WebSocket(STT_URL, { headers });
    const queue = [];
    let opened = false;

    const sendUpstream = (data, binary) => {
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary });
      } else if (binary && queue.length < 200) {
        queue.push(data);
      }
    };

    browser.on('message', (data, isBinary) => {
      if (isBinary) {
        sendUpstream(data, true);
        return;
      }
      // The page needs `commit`; all other control frames stay blocked.
      try {
        const msg = JSON.parse(data.toString());
        if (msg?.type === 'commit') sendUpstream(JSON.stringify(msg), false);
      } catch { /* ignore malformed text */ }
    });

    upstream.on('open', () => {
      opened = true;
      for (const frame of queue.splice(0)) upstream.send(frame, { binary: true });
    });

    upstream.on('message', (data, isBinary) => {
      if (browser.readyState !== WebSocket.OPEN) return;
      if (!isBinary) browser.send(data.toString());
    });

    upstream.on('error', () => {
      try { browser.close(1011, 'upstream error'); } catch { /* ignore */ }
    });

    upstream.on('close', () => {
      try { browser.close(1000, 'upstream closed'); } catch { /* ignore */ }
    });

    browser.on('close', () => {
      try { upstream.close(); } catch { /* ignore */ }
    });

    browser.on('error', () => {
      try { upstream.close(); } catch { /* ignore */ }
    });

    if (!opened) {
      // `opened` is only informational; frames queue until the upstream opens.
    }
  });
});

server.listen(PORT, () => {
  console.log(`Voice relay listening on http://localhost:${PORT}`);
  console.log(GNANI_KEY ? 'Gnani key: loaded (server-side only)' : 'Gnani key: missing — set GNANI_API_KEY');
});
