import React from 'react';
import { Check, Undo2, Volume2 } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { rupees } from '../lib/format.js';

/**
 * The “spoken entry” bar. It appears after every save and stays for the cancel window.
 * “Nahi” or the button appends an undo event; “Keep it” dismisses immediately.
 */
export default function ReadbackBar({ lang, data, listening = false, onCancel, onKeep }) {
  if (!data) return null;
  const typeKey = data.type === 'payment' ? 'home.entryPayment' : data.type === 'writeoff' ? 'home.entryWriteoff' : 'home.entryCredit';

  return (
    <div className="readback-bar" role="status" aria-live="polite">
      <div className="readback-bar__icon" aria-hidden="true">
        <Check size={20} strokeWidth={2.8} />
      </div>
      <div className="readback-bar__text">
        <strong>{t(lang, 'readback.saved')}</strong>
        <span>
          {data.name ? `${data.name} · ` : ''}
          {t(lang, typeKey)} {rupees(data.amount)}
        </span>
        <em className={listening ? 'is-listening' : ''}>
          <Volume2 size={14} />
          {listening ? t(lang, 'readback.hint') : t(lang, 'readback.hint')}
        </em>
      </div>
      <div className="readback-bar__actions">
        <button type="button" className="readback-bar__keep" onClick={onKeep}>
          {t(lang, 'readback.keep')}
        </button>
        <button type="button" className="readback-bar__cancel" onClick={onCancel}>
          <Undo2 size={16} />
          {t(lang, 'readback.cancel')}
        </button>
      </div>
    </div>
  );
}
