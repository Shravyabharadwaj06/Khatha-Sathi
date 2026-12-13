import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store.jsx';
import { useRoute, navigate } from '../lib/router.js';
import { t } from '../lib/i18n.js';
import { createWakePhraseListener } from '../lib/wake.js';

/** App-wide "Hey Chotu" listener. It is active only when the shopkeeper enables it. */
export default function ChotuWake() {
  const { settings, notify } = useApp();
  const route = useRoute();
  const warnedRef = useRef(false);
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
    const listener = createWakePhraseListener({
      language: settings.language,
      onWake: () => {
        try { window.sessionStorage.setItem('ks-chotu-wake', '1'); } catch { /* private mode */ }
        notify(t(settings.language, 'chotu.wakeHeard'), 'ok');
        navigate('/chotu');
      },
      onError: (error) => {
        if (warnedRef.current) return;
        warnedRef.current = true;
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          notify(t(settings.language, 'chotu.micBlocked'), 'error');
        }
      }
    });
    listener.start();
    return () => listener.stop();
  }, [enabled, settings.language, settings.chotuWakeEnabled, settings.chotuEnabled, notify]);

  return null;
}
