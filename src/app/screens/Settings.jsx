import React, { useRef, useState } from 'react';
import { ArrowLeft, Lock, Download, Upload, Shield, Trash2, Plus, X, FileJson, KeyRound } from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';
import { hashPin, isPinSet } from '../lib/settings.js';
import { encryptJson, decryptJson } from '../lib/crypto.js';
import { saveLedgerSnapshot, clearLedgerStorage } from '../lib/secureStore.js';
import LanguageToggle from '../components/LanguageToggle.jsx';
import Button from '../components/Button.jsx';
import { navigate } from '../lib/router.js';

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Settings({ lang }) {
  const { settings, updateSettings, setLanguage, exportJSON, notify, demo, ledger, setPinCode } = useApp();
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [hotWord, setHotWord] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const fileRef = useRef(null);

  const savePin = async () => {
    if (!/^\d{4}$/.test(pin) || pin !== pin2) {
      notify(t(lang, 'settings.pinMismatch'), 'error');
      feedback.error();
      return;
    }
    await setPinCode(pin);
    setPin(''); setPin2('');
    feedback.success();
    notify(t(lang, 'settings.pinSaved'), 'ok');
  };

  const addHotWord = () => {
    const v = hotWord.trim().slice(0, 40);
    if (!v) return;
    const next = [...new Set([...(settings.hotWords || []), v])].slice(0, 50);
    updateSettings({ hotWords: next });
    setHotWord('');
    feedback.tap();
  };

  const removeHotWord = (word) => {
    updateSettings({ hotWords: (settings.hotWords || []).filter((w) => w !== word) });
  };

  const exportPlain = () => {
    feedback.tap();
    download('khatha-sathi-backup.json', JSON.stringify(exportJSON(), null, 2), 'application/json');
    notify(t(lang, 'common.done'), 'ok');
  };

  const exportEncrypted = async () => {
    const pass = passphrase || pin || '';
    if (pass.length < 4) { notify(t(lang, 'settings.passphraseNeeded'), 'error'); return; }
    try {
      const payload = await encryptJson(exportJSON(), pass);
      download('khatha-sathi-backup.enc.json', JSON.stringify(payload, null, 2), 'application/json');
      notify(t(lang, 'settings.exportedEncrypted'), 'ok');
      feedback.success();
    } catch {
      notify(t(lang, 'voice.error'), 'error');
      feedback.error();
    }
  };

  const restoreFile = async (file) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      let data = payload;
      if (payload?.format === 'khatha-sathi-encrypted-v1') {
        const pass = passphrase || window.prompt(t(lang, 'settings.enterPassphrase')) || '';
        data = await decryptJson(payload, pass);
      }
      if (!data || !Array.isArray(data.events)) throw new Error('BAD_BACKUP');
      await clearLedgerStorage();
      await saveLedgerSnapshot(data, { pin: null });
      notify(t(lang, 'settings.restored'), 'ok');
      feedback.success();
      window.setTimeout(() => window.location.reload(), 400);
    } catch {
      notify(t(lang, 'settings.restoreFailed'), 'error');
      feedback.error();
    }
  };

  const consentLog = settings.consentLog || [];

  return (
    <div className="screen settings">
      <header className="screen__top">
        <button type="button" className="icon-btn" onClick={() => navigate('/reports')} aria-label={t(lang, 'common.back')}>
          <ArrowLeft size={22} />
        </button>
        <div>
          <h1>{t(lang, 'settings.title')}</h1>
          <p className="small muted">{t(lang, 'settings.subtitle')}</p>
        </div>
      </header>

      <section className="settings-card">
        <div className="setting-row">
          <div className="setting-row__text">
            <strong>{t(lang, 'settings.language')}</strong>
            <span className="small muted">{t(lang, 'settings.languageHint')}</span>
          </div>
          <LanguageToggle value={lang} onChange={setLanguage} />
        </div>
      </section>

      <section className="settings-card">
        <h2><Lock size={18} /> {t(lang, 'settings.pinTitle')}</h2>
        <p className="small muted">{isPinSet(settings) ? t(lang, 'settings.pinSet') : t(lang, 'settings.pinNotSet')}</p>
        <div className="form-stack">
          <label className="field-label" htmlFor="set-pin">{t(lang, 'settings.newPin')}</label>
          <input id="set-pin" className="plain-input" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" maxLength={4} placeholder="1234" />
          <label className="field-label" htmlFor="set-pin2">{t(lang, 'settings.confirmPin')}</label>
          <input id="set-pin2" className="plain-input" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" maxLength={4} placeholder="1234" />
          <Button type="button" variant="primary" icon={KeyRound} onClick={savePin}>{t(lang, 'settings.savePin')}</Button>
          <p className="small muted">{t(lang, 'settings.pinSensitiveNote')}</p>
        </div>
      </section>

      <section className="settings-card">
        <h2>{t(lang, 'settings.hotWords')}</h2>
        <p className="small muted">{t(lang, 'settings.hotWordsHint')}</p>
        <div className="alias-row">
          <input className="plain-input" value={hotWord} onChange={(e) => setHotWord(e.target.value)} placeholder={t(lang, 'settings.hotWordPlaceholder')} />
          <button type="button" className="btn btn--secondary btn--sm" onClick={addHotWord}><Plus size={16} /> {t(lang, 'customers.addAlias')}</button>
        </div>
        <div className="alias-chips">
          {(settings.hotWords || []).map((w) => (
            <span key={w} className="chip chip--static">{w}<button type="button" className="chip__x" onClick={() => removeHotWord(w)} aria-label={t(lang, 'common.close')}>×</button></span>
          ))}
        </div>
      </section>

      <section className="settings-card">
        <h2><Shield size={18} /> {t(lang, 'settings.backupTitle')}</h2>
        <p className="small muted">{t(lang, 'settings.backupHint')}</p>
        <label className="field-label" htmlFor="backup-pass">{t(lang, 'settings.passphrase')}</label>
        <input id="backup-pass" className="plain-input" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder={t(lang, 'settings.passphrasePlaceholder')} />
        <div className="report-actions">
          <button type="button" className="report-action" onClick={exportPlain}><FileJson size={21} /><span>{t(lang, 'settings.exportPlain')}</span></button>
          <button type="button" className="report-action" onClick={exportEncrypted}><Download size={21} /><span>{t(lang, 'settings.exportEncrypted')}</span></button>
          <button type="button" className="report-action" onClick={() => fileRef.current?.click()}><Upload size={21} /><span>{t(lang, 'settings.restore')}</span></button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) restoreFile(f); e.target.value = ''; }} />
      </section>

      <section className="settings-card">
        <h2>{t(lang, 'settings.consentTitle')}</h2>
        <p className="small muted">{t(lang, 'settings.consentHint')}</p>
        {consentLog.length === 0 ? <p className="small muted">{t(lang, 'settings.noConsent')}</p> : (
          <ul className="history-list">
            {consentLog.slice().reverse().map((entry, i) => (
              <li key={i} className="history-row"><div><strong>{entry.action}</strong><span className="small muted">{new Date(entry.at).toLocaleString()}</span></div></li>
            ))}
          </ul>
        )}
        <Button type="button" variant="secondary" onClick={() => {
          const entry = { at: Date.now(), action: 'consent-accepted', note: 'Local ledger + optional voice relay' };
          updateSettings({ consentLog: [...consentLog, entry] });
          notify(t(lang, 'common.done'), 'ok');
        }}>{t(lang, 'settings.recordConsent')}</Button>
      </section>
    </div>
  );
}
