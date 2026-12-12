// Shared review list: propose a set of entries, have the shopkeeper check each,
// then commit the kept ones. Used by Bahi import and bulk voice entries.
import React, { useState } from 'react';
import { Check, X, ArrowRight } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { rupees } from '../lib/format.js';
import { feedback } from '../lib/feedback.js';

export default function ReviewList({ entries, lang, title, confirmLabel, onConfirm, onCancel, confirming = false }) {
  const [kept, setKept] = useState(() => entries.map(() => true));
  const toggle = (i) => {
    feedback.tap();
    setKept((prev) => prev.map((v, idx) => (idx === i ? !v : v)));
  };
  const setAll = (value) => {
    feedback.tap();
    setKept(entries.map(() => value));
  };
  const keptEntries = entries.filter((_, i) => kept[i]);
  const total = keptEntries.reduce((n, e) => n + (Number(e.amount) || 0), 0);

  return (
    <div className="review-list">
      <div className="review-list__head">
        <h2>{title}</h2>
        <button type="button" className="text-btn text-btn--danger" onClick={onCancel}>{t(lang, 'common.cancel')}</button>
      </div>
      <p className="small muted">{t(lang, 'review.hint')}</p>

      <div className="review-list__toolbar">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll(true)}>{t(lang, 'review.selectAll')}</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll(false)}>{t(lang, 'review.selectNone')}</button>
      </div>

      <ul className="review-list__items">
        {entries.map((entry, i) => {
          const ok = kept[i] && entry.ok !== false;
          return (
            <li key={i} className={`review-item${ok ? ' is-kept' : ''}`}>
              <button type="button" className="review-item__check" onClick={() => toggle(i)} aria-pressed={ok} aria-label={t(lang, ok ? 'review.uncheck' : 'review.check')}>
                {ok ? <Check size={18} /> : <X size={18} />}
              </button>
              <div className="review-item__main">
                <div className="review-item__top">
                  <strong>{entry.matchedName || entry.customerName}</strong>
                  <span className="review-item__amount num">{rupees(entry.amount)}</span>
                </div>
                <span className="small muted">
                  <span className={`type-tag type-tag--${entry.type || 'credit'}`}>{t(lang, `confirm.${entry.type || 'credit'}`)}</span>
                  {!entry.matched && entry.customerId == null ? <span className="review-item__new"> · {t(lang, 'review.newCustomer')}</span> : null}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="review-list__foot">
        <div className="review-list__total">
          <span className="small muted">{t(lang, 'review.total')} · {keptEntries.length}/{entries.length}</span>
          <strong className="num num--lg">{rupees(total)}</strong>
        </div>
        <button type="button" className="btn btn--primary btn--lg btn--full" onClick={() => onConfirm(keptEntries)} disabled={keptEntries.length === 0 || confirming}>
          <Check size={20} /> {confirmLabel || t(lang, 'review.confirm')} <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
