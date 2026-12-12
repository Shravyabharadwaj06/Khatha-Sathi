import React from 'react';
import { X, ArrowDownLeft, Mic } from 'lucide-react';
import Sheet from './Sheet.jsx';
import Avatar from './Avatar.jsx';
import { t } from '../lib/i18n.js';
import { rupees } from '../lib/format.js';

export default function BalanceSheet({ lang, customer, row, onClose, onOpenCustomer, onVoice }) {
  const balance = row?.balance ?? 0;
  const overdue = balance > 0 && (row?.ageDays || 0) >= 30;

  return (
    <Sheet onClose={onClose} labelledBy="balance-title">
      <div className="sheet__head">
        <h2 id="balance-title">{t(lang, 'voice.balanceTitle')}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'common.close')}>
          <X size={22} />
        </button>
      </div>

      <div className="balance-answer">
        <Avatar name={customer?.name || '?'} size={56} />
        <h3>{customer?.name || t(lang, 'voice.balanceFor', { name: '' })}</h3>
        <p className={`num num--xl${overdue ? ' text-overdue' : ''}`}>{rupees(Math.abs(balance))}</p>
        <p className="muted">
          {balance > 0
            ? t(lang, 'ask.balanceIs', { name: customer?.name || '', amount: rupees(balance) })
            : balance < 0
              ? t(lang, 'ask.advance', { name: customer?.name || '', amount: rupees(-balance) })
              : t(lang, 'ask.noDues', { name: customer?.name || '' })}
        </p>
        <p className="small faint">{t(lang, 'voice.balanceHint')}</p>
      </div>

      <div className="sheet__actions">
        <button type="button" className="btn btn--secondary btn--lg" onClick={onVoice}>
          <Mic size={20} /> {t(lang, 'home.micHint')}
        </button>
        {customer ? (
          <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={() => onOpenCustomer(customer)}>
            <ArrowDownLeft size={20} /> {t(lang, 'customers.open')}
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}
