import React, { useEffect, useState } from 'react';
import { Download, Check } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';

function isStandalone() {
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone
  );
}

/** Native PWA install prompt, shown only when the browser says install is available. */
export default function InstallPrompt({ lang }) {
  const [promptEvent, setPromptEvent] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const onInstallable = (event) => {
      event.preventDefault();
      setPromptEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onInstallable);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallable);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || !promptEvent) return null;

  const install = async () => {
    feedback.tap();
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch { /* the browser may withdraw its prompt */ }
    setPromptEvent(null);
  };

  return (
    <section className="install-card" aria-label={t(lang, 'install.title')}>
      <span className="install-card__icon"><Download size={21} /></span>
      <div className="install-card__text">
        <strong>{t(lang, 'install.title')}</strong>
        <span className="small muted">{t(lang, 'install.body')}</span>
      </div>
      <button type="button" className="btn btn--primary btn--sm" onClick={install}>
        <Check size={17} /> {t(lang, 'install.action')}
      </button>
    </section>
  );
}
