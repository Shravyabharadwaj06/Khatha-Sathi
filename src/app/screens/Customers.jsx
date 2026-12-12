import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, Plus, Search, Phone, Mic, ArrowUpRight, ArrowDownLeft, ChevronRight, X, UserPlus, NotebookPen
} from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { rupees, dayLabel, shortDate } from '../lib/format.js';
import { feedback } from '../lib/feedback.js';
import Avatar from '../components/Avatar.jsx';
import Sheet from '../components/Sheet.jsx';
import Button from '../components/Button.jsx';
import { navigate } from '../lib/router.js';

const MONEY = new Set(['credit', 'payment', 'writeoff']);

function AddCustomerSheet({ lang, onClose }) {
  const { addCustomer, notify } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    if (!name.trim()) {
      setError(t(lang, 'confirm.invalidCustomer'));
      return;
    }
    try {
      const result = addCustomer({ name: name.trim(), phone: phone.trim() || null });
      feedback.success();
      notify(t(lang, result.created ? 'customers.added' : 'customers.exists'), 'ok');
      onClose(result.customer);
    } catch {
      setError(t(lang, 'confirm.invalidCustomer'));
      feedback.error();
    }
  };

  return (
    <Sheet onClose={() => onClose(null)} labelledBy="add-customer-title">
      <div className="sheet__head">
        <h2 id="add-customer-title">{t(lang, 'customers.addTitle')}</h2>
        <button type="button" className="icon-btn" onClick={() => onClose(null)} aria-label={t(lang, 'common.close')}>
          <X size={22} />
        </button>
      </div>
      <form onSubmit={submit} className="form-stack">
        <label className="field-label" htmlFor="new-customer-name">{t(lang, 'customers.namePlaceholder')}</label>
        <input
          id="new-customer-name"
          className="plain-input"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(''); }}
          placeholder={t(lang, 'customers.namePlaceholder')}
          autoComplete="off"
        />
        <label className="field-label" htmlFor="new-customer-phone">{t(lang, 'customers.phonePlaceholder')}</label>
        <input
          id="new-customer-phone"
          className="plain-input"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 16))}
          inputMode="tel"
          placeholder={t(lang, 'customers.phonePlaceholder')}
          autoComplete="tel"
        />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <Button type="submit" variant="primary" size="lg" full icon={UserPlus}>{t(lang, 'customers.addButton')}</Button>
      </form>
    </Sheet>
  );
}

function CustomerRow({ customer, lang }) {
  const overdue = customer.balance > 0 && customer.ageDays >= 30;
  const status = customer.balance > 0
    ? `${rupees(customer.balance)} ${t(lang, 'customers.balance')}`
    : customer.balance < 0
      ? `${t(lang, 'customers.advance')} ${rupees(-customer.balance)}`
      : t(lang, 'customers.clear');

  return (
    <a className="customer-row" href={`#/customers/${encodeURIComponent(customer.id)}`} onClick={() => feedback.tap()}>
      <Avatar name={customer.name} size={46} />
      <div className="customer-row__main">
        <strong>{customer.name}</strong>
        <span className="small muted">
          {customer.entries
            ? t(lang, 'customers.lastSeen', { when: dayLabel(customer.lastAt, lang, t) })
            : t(lang, 'customers.noEntries')}
        </span>
      </div>
      <div className={`customer-row__amount${overdue ? ' is-overdue' : ''}`}>
        <span className="num">{status}</span>
        {overdue ? <span className="tiny overdue-tag">{t(lang, 'customers.overdueDays', { days: customer.ageDays })}</span> : null}
      </div>
      <ChevronRight size={18} className="customer-row__chevron" aria-hidden="true" />
    </a>
  );
}

function CustomerDetail({ customer, lang, onVoice, onManual }) {
  const { ledger, version, events } = useApp();
  const view = useMemo(() => {
    try { return ledger.getCustomer(customer.id); } catch { return null; }
  }, [ledger, customer.id, version]);

  const voided = useMemo(
    () => new Set(events.filter((e) => e.type === 'undo').map((e) => e.data?.targetId).filter(Boolean)),
    [events]
  );

  const row = view?.row;
  const overdue = customer.balance > 0 && (row?.ageDays || 0) >= 30;
  const history = (view?.events || []).filter((e) => e.type !== 'promise' && e.type !== 'message');

  const buckets = [
    ['customers.age0', row?.buckets?.d0_7 || 0],
    ['customers.age8', row?.buckets?.d8_30 || 0],
    ['customers.age31', row?.buckets?.d31_60 || 0],
    ['customers.age60', row?.buckets?.d60p || 0]
  ];
  const maxBucket = Math.max(1, ...buckets.map(([, value]) => value));

  return (
    <div className="screen customer-detail">
      <header className="screen__top screen__top--detail">
        <button type="button" className="icon-btn" onClick={() => navigate('/customers')} aria-label={t(lang, 'common.back')}>
          <ArrowLeft size={22} />
        </button>
        <div className="detail-id">
          <h1>{customer.name}</h1>
          <p className="small muted">
            {customer.createdAt ? t(lang, 'customers.since', { when: shortDate(customer.createdAt) }) : ''}
          </p>
        </div>
        {customer.phone ? (
          <a className="icon-btn" href={`tel:${customer.phone.replace(/\s/g, '')}`} aria-label={t(lang, 'customers.call')}>
            <Phone size={20} />
          </a>
        ) : null}
      </header>

      <section className={`customer-hero${customer.balance > 0 ? ' is-due' : ''}`}>
        <Avatar name={customer.name} size={54} />
        <div className="customer-hero__stat">
          <span className="small">{customer.balance > 0 ? t(lang, 'customers.balance') : customer.balance < 0 ? t(lang, 'customers.advance') : t(lang, 'customers.clear')}</span>
          <strong className={`num num--xl${overdue ? ' text-overdue' : ''}`}>{rupees(Math.abs(customer.balance))}</strong>
          <span className="tiny muted">
            {t(lang, 'customers.entriesCount', { count: customer.entries })}
            {overdue ? ` · ${t(lang, 'customers.overdueDays', { days: row.ageDays })}` : ''}
          </span>
        </div>
      </section>

      <div className="detail-actions">
        <button type="button" className="btn btn--primary" onClick={() => { feedback.tap(); onManual(customer, 'credit'); }}>
          <ArrowUpRight size={19} /> {t(lang, 'customers.recordCredit')}
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => { feedback.tap(); onManual(customer, 'payment'); }}>
          <ArrowDownLeft size={19} /> {t(lang, 'customers.recordPayment')}
        </button>
      </div>

      <section className="ageing-card">
        <h2>{t(lang, 'customers.ageing')}</h2>
        <div className="ageing-bars">
          {buckets.map(([key, value]) => (
            <div key={key} className="ageing-bar">
              <span className="small muted">{t(lang, key)}</span>
              <span className="ageing-bar__track">
                <span className={`ageing-bar__fill${key === 'customers.age31' || key === 'customers.age60' ? ' is-overdue' : ''}`} style={{ width: `${Math.max(2, (value / maxBucket) * 100)}%` }} />
              </span>
              <span className="small tabular">{rupees(value)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="history">
        <div className="section-head"><h2>{t(lang, 'home.recent')}</h2></div>
        {history.length === 0 ? (
          <p className="muted small">{t(lang, 'customers.noEntries')}</p>
        ) : (
          <ul className="history-list">
            {history.map((event) => {
              const isMoney = MONEY.has(event.type);
              const undone = voided.has(event.id);
              const label = event.type === 'credit' ? t(lang, 'home.entryCredit')
                : event.type === 'payment' ? t(lang, 'home.entryPayment')
                  : event.type === 'writeoff' ? t(lang, 'home.entryWriteoff')
                    : event.type === 'correction' ? t(lang, 'confirm.change')
                      : t(lang, 'common.undo');
              return (
                <li key={event.id} className={`history-row${undone ? ' is-undone' : ''}`}>
                  <span className={`history-row__dot history-row__dot--${event.type}`} aria-hidden="true" />
                  <div>
                    <strong>{label}</strong>
                    <span className="small muted">{dayLabel(event.at, lang, t)}</span>
                  </div>
                  {isMoney ? <span className="num">{event.type === 'credit' ? '+' : '−'}{rupees(event.data?.amount)}</span> : <span className="small muted">—</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn--ghost btn--full detail-voice" onClick={() => { feedback.mic(); onVoice(); }}>
        <Mic size={19} /> {t(lang, 'home.micHint')}
      </button>
    </div>
  );
}

export default function Customers({ param, lang, onVoice, onManual }) {
  const { customers } = useApp();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const selected = param ? customers.find((c) => c.id === param) : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').includes(q) ||
      (c.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
  }, [customers, query]);

  if (param) {
    if (!selected) {
      return (
        <div className="screen">
          <header className="screen__top">
            <button type="button" className="icon-btn" onClick={() => navigate('/customers')} aria-label={t(lang, 'common.back')}>
              <ArrowLeft size={22} />
            </button>
            <h1>{t(lang, 'customers.title')}</h1>
          </header>
          <p className="muted">{t(lang, 'customers.noMatch')}</p>
        </div>
      );
    }
    return <CustomerDetail customer={selected} lang={lang} onVoice={onVoice} onManual={onManual} />;
  }

  return (
    <div className="screen customers">
      <header className="screen__top">
        <div>
          <h1>{t(lang, 'customers.title')}</h1>
          <p className="small muted">{t(lang, 'customers.all')} · {customers.length}</p>
        </div>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setAdding(true)}>
          <Plus size={18} /> {t(lang, 'customers.addButton')}
        </button>
      </header>

      <div className="search-box">
        <Search size={19} aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'customers.searchPlaceholder')}
          aria-label={t(lang, 'customers.searchPlaceholder')}
          autoComplete="off"
        />
        {query ? (
          <button type="button" className="icon-btn icon-btn--sm" onClick={() => setQuery('')} aria-label={t(lang, 'common.close')}>
            <X size={17} />
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-card empty-card--flat">
          <span className="empty-card__icon"><NotebookPen size={24} /></span>
          <h3>{customers.length ? t(lang, 'customers.noMatch') : t(lang, 'home.noEntriesTitle')}</h3>
          <p className="muted">{customers.length ? '' : t(lang, 'home.noEntriesBody')}</p>
          <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>{t(lang, 'customers.addButton')}</Button>
        </div>
      ) : (
        <ul className="customer-list">
          {filtered.map((customer) => <CustomerRow key={customer.id} customer={customer} lang={lang} />)}
        </ul>
      )}

      {adding ? <AddCustomerSheet lang={lang} onClose={(customer) => { setAdding(false); if (customer) navigate(`/customers/${encodeURIComponent(customer.id)}`); }} /> : null}
    </div>
  );
}
