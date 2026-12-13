import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store.jsx';
import { useRoute } from '../lib/router.js';
import { t } from '../lib/i18n.js';
import { createWakePhraseListener, createLocalWakeWordListener } from '../lib/wake.js';
import { chotuWakeDetect } from '../lib/chotu.js';

/** App-wide "Hey Chotu" listener. On by default (Settings can turn it off);
 *  wakes the floating orb in place — never navigates. */
export default function ChotuWake() {
  const { settings, notify } = useApp();
  const route = useRoute();
  const warnedRef = useRef(false);
  const listenerRef = useRef(null);
  const [voiceActive, setVoiceActive] = useState(Boolean(typeof window !== 'undefined' && window.__ksVoiceActive));
  const enabled = Boolean(settings.chotuEnabled && settings.chotuWakeEnabled)
    && route.name !== 'chotu'
    && !voiceActive;

  useEffect(() => {
    const onVoiceState = (event) => setVoiceActive(Boolean(event.detail?.active));
    window.addEventListener('khatha:voice-state', onVoiceState);
    return () => window.removeEventListener('khatha:voice-state', onVoiceState);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const localMode = settings.chotuWakeMode === 'local';
    const onWake = () => {
      try { window.sessionStorage.setItem('ks-chotu-wake', '1'); } catch { /* private mode */ }
      notify(t(settings.language, 'chotu.wakeHeard'), 'ok');
      // Wake in place: the floating Chotu orb listens for this and opens its
      // panel on the current page — no navigation to a separate Chotu page.
      window.dispatchEvent(new CustomEvent('khatha:chotu-wake'));
    };
    const onError = (error) => {
      if (warnedRef.current) return;
      warnedRef.current = true;
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        notify(t(settings.language, 'chotu.micBlocked'), 'error');
      }
    };
    const listener = localMode
      ? createLocalWakeWordListener({ settings, detect: chotuWakeDetect, onWake, onError })
      : createWakePhraseListener({ language: settings.language, onWake, onError });
    listenerRef.current = listener;
    listener.start();
    return () => {
      listener.stop();
      if (listenerRef.current === listener) listenerRef.current = null;
    };
  }, [enabled, settings.language, settings.chotuWakeEnabled, settings.chotuWakeMode, settings.chotuEnabled, notify]);

  // A first start can be blocked before mic permission exists (no user gesture
  // yet). The first tap/keypress anywhere re-arms the same listener.
  useEffect(() => {
    if (!enabled) return undefined;
    const rearm = () => listenerRef.current?.start();
    window.addEventListener('pointerdown', rearm, { once: true });
    window.addEventListener('keydown', rearm, { once: true });
    return () => {
      window.removeEventListener('pointerdown', rearm);
      window.removeEventListener('keydown', rearm);
    };
  }, [enabled]);

  return null;
}
