// Small, reliable feedback: a short haptic where supported, and a quiet Web Audio tone.
// Everything here is optional and must never throw into a React event handler.

let ctx = null;

function audio() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!ctx) ctx = new Ctx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

export function haptic(pattern = 12) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch { /* ignore */ }
}

export function tone(freq = 660, duration = 0.08, { type = 'sine', gain = 0.035, delay = 0 } = {}) {
  const c = audio();
  if (!c) return;
  try {
    const start = c.currentTime + delay;
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(c.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch { /* ignore */ }
}

export const feedback = {
  tap() { haptic(8); },
  mic() { haptic(14); tone(520, 0.07, { gain: 0.025 }); tone(760, 0.07, { gain: 0.025, delay: 0.07 }); },
  success() { haptic([10, 40, 18]); tone(620, 0.09, { gain: 0.03 }); tone(880, 0.12, { gain: 0.03, delay: 0.09 }); },
  error() { haptic([18, 50, 18]); tone(210, 0.14, { type: 'triangle', gain: 0.04 }); },
  undo() { haptic(16); tone(420, 0.08, { gain: 0.025 }); tone(300, 0.1, { gain: 0.025, delay: 0.07 }); }
};

export default feedback;
