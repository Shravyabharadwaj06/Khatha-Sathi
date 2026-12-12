import React, { useEffect, useState } from 'react';
import { Lock, Delete, ShieldCheck } from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';
import LanguageToggle from '../components/LanguageToggle.jsx';

export default function LockScreen({ lang }) {
  const { settings, unlock, resetAll, setLanguage } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const [busy, setBusy] = useState(false);

  const attempt = async (value = pin) => {
    if (value.length !== 4 || busy) return;
    setBusy(true);
    try {
      const ok = await unlock(value);
      if (ok) {
        feedback.success();
        setError('');
      } else {
        feedback.error();
        setError(t(lang, 'lock.wrong'));
        setShake(true);
        setPin('');
        setTimeout(() => setShake(false), 380);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (pin.length === 4) attempt(pin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const add = (digit) => {
    feedback.tap();
    setError('');
    setPin((p) => (p + digit).slice(0, 4));
  };

  return (
    <div className="lock-screen">
      <header className="lock-screen__top">
        <span className="brand-mark"><span className="brand-mark__dot" /> {t(lang, 'app.name')}</span>
        <LanguageToggle value={lang} onChange={setLanguage} />
      </header>

      <div className={`lock-card${shake ? ' is-shaking' : ''}`}>
        <div className="lock-card__icon"><Lock size={28} /></div>
        <h1>{t(lang, 'lock.title')}</h1>
        <p className="muted">{settings.shopName || t(lang, 'app.shopFallback')}</p>

        <div className="pin-display" aria-label={t(lang, 'lock.enter')}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`pin-display__dot${pin.length > i ? ' is-filled' : ''}`} />
          ))}
        </div>

        <div className="pin-pad" role="group" aria-label={t(lang, 'lock.enter')}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
            <button key={digit} type="button" className="pin-key" onClick={() => add(String(digit))}>{digit}</button>
          ))}
          <span className="pin-key pin-key--empty" />
          <button type="button" className="pin-key" onClick={() => add('0')}>0</button>
          <button type="button" className="pin-key pin-key--soft" onClick={() => { feedback.tap(); setPin((p) => p.slice(0, -1)); }} aria-label={t(lang, 'common.back')}>
            <Delete size={22} />
          </button>
        </div>

        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <button type="button" className="btn btn--primary btn--lg btn--full" onClick={() => attempt()} disabled={pin.length !== 4 || busy}>
          <ShieldCheck size={20} /> {busy ? '...' : t(lang, 'lock.unlock')}
        </button>
        <button
          type="button"
          className="text-btn lock-forgot"
          onClick={() => { if (window.confirm(t(lang, 'lock.forgotConfirm'))) resetAll(); }}
        >
          {t(lang, 'lock.forgot')}
        </button>
      </div>
    </div>
  );
}
