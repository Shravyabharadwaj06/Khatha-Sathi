import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck, Undo2, Pencil, Check } from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { rupees, dayLabel } from '../lib/format.js';
import { feedback } from '../lib/feedback.js';
import { navigate } from '../lib/router.js';
import Sheet from '../components/Sheet.jsx';

export default function DisputesInbox({ lang }) {
  const {
    getOpenDisputes, resolveDispute, undo, append, customers, events, notify
  } = useApp();
  const disputes = getOpenDisputes();
  const [correctTarget, setCorrectTarget] = useState(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const customerName = (id) => customers.find((c) => c.id === id)?.name || id || '—';
  const targetFor = (d) => events.find((e) => e.id === d.targetId);

  const doConfirm = (d) => {
    feedback.tap();
    try {
      resolveDispute({ disputeEventId: d.eventId, action: 'confirm' });
      feedback.success();
      notify(t(lang, 'disputes.confirmDone'), 'ok');
    } catch {
      feedback.error();
    }
  };

  const doVoid = (d) => {
    feedback.tap();
    try {
      undo(d.targetId, 'Voided via dispute inbox');
      feedback.undo();
      notify(t(lang, 'disputes.voidDone'), 'ok');
    } catch {
      feedback.error();
    }
  };

  const openCorrect = (d) => {
    feedback.tap();
    const target = targetFor(d);
    setCorrectTarget(d);
    setAmount(String(target?.data?.amount || ''));
    setNote('');
  };

  const doCorrect = (e) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!Number.isInteger(amt) || amt < 1) { feedback.error(); return; }
    try {
      append('correction', {
        targetId: correctTarget.targetId,
        patch: { amount: amt },
        reason: note?.trim() || 'Corrected via dispute inbox'
      });
      feedback.success();
      notify(t(lang, 'disputes.corrected'), 'ok');
      setCorrectTarget(null);
      setAmount(''); setNote('');
    } catch {
      feedback.error();
    }
  };

  return (
    <div className="screen disputes">
      <header className="screen__top">
        <button type="button" className="icon-btn" onClick={() => navigate('/')} aria-label={t(lang, 'common.back')}>
          <ArrowLeft size={22} />
        </button>
        <div>
          <h1>{t(lang, 'disputes.title')}</h1>
          <p className="small muted">{t(lang, 'disputes.subtitle')}</p>
        </div>
        {disputes.length ? <span className="dispute-count">{disputes.length}</span> : null}
      </header>

      {disputes.length === 0 ? (
        <div className="empty-card">
          <span className="empty-card__icon"><ShieldCheck size={26} /></span>
          <h3>{t(lang, 'disputes.empty')}</h3>
          <p className="muted">{t(lang, 'disputes.emptyBody')}</p>
        </div>
      ) : (
        <ul className="dispute-list">
          {disputes.map((d) => {
            const target = targetFor(d);
            if (!target) return null;
            const name = customerName(d.customerId);
            const isCredit = target.type === 'credit';
            return (
              <li key={d.eventId} className="dispute-row">
                <div className="dispute-row__main">
                  <strong>{name}</strong>
                  <span className="small muted">
                    {isCredit ? '+' : '−'}{rupees(target.data?.amount)} · #{target.seq}
                    {d.reason ? ` · ${d.reason}` : ''}
                  </span>
                  <span className="small muted">{dayLabel(d.at, lang, t)} · {t(lang, 'disputes.sourceVoice')}</span>
                </div>
                <div className="dispute-row__actions">
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => doConfirm(d)}>
                    <Check size={16} /> {t(lang, 'disputes.confirm')}
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => openCorrect(d)}>
                    <Pencil size={16} /> {t(lang, 'disputes.correct')}
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => doVoid(d)}>
                    <Undo2 size={16} /> {t(lang, 'disputes.void')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {correctTarget ? (
        <Sheet onClose={() => setCorrectTarget(null)} labelledBy="correct-dispute-title">
          <div className="sheet__head">
            <h2 id="correct-dispute-title"><Pencil size={18} /> {t(lang, 'disputes.correct')}</h2>
          </div>
          <form onSubmit={doCorrect} className="form-stack">
            <label className="field-label" htmlFor="correct-amount">{t(lang, 'confirm.amount')}</label>
            <input
              id="correct-amount"
              className="plain-input"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              autoComplete="off"
            />
            <label className="field-label" htmlFor="correct-note">{t(lang, 'confirm.note')}</label>
            <input
              id="correct-note"
              className="plain-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="btn btn--primary btn--full"><Check size={18} /> {t(lang, 'disputes.corrected')}</button>
          </form>
        </Sheet>
      ) : null}
    </div>
  );
}
