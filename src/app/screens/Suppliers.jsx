// Reverse khata: what the shopkeeper owes to suppliers. Same voice/commit pattern
// as the customer ledger but visually distinct (saffron) and separate in the chain.
import React, { useState, useMemo } from 'react';
import { ArrowLeft, Plus, ChevronRight, ArrowUpRight, ArrowDownLeft, Upload } from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { rupees, dayLabel, shortDate } from '../lib/format.js';
import { feedback } from '../lib/feedback.js';
import { navigate } from '../lib/router.js';
import Sheet from '../components/Sheet.jsx';

const SUPPLIER_TYPES = [
  { type: 'purchase', key: 'khata.purchase' },
  { type: 'payment', key: 'khata.payment' }
];

function SupplierForm({ lang, supplier, onClose, onSubmit }) {
  const [type, setType] = useState('purchase');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e?.preventDefault?.();
    const amt = Number(amount);
    if (!Number.isInteger(amt) || amt < 1) { setError(t(lang, 'confirm.invalidAmount')); feedback.error(); return; }
    try {
      onSubmit({ supplierId: supplier.id, type, amount: amt, note: note.trim() || null });
      onClose();
    } catch {
      setError(t(lang, 'khata.saveError'));
      feedback.error();
    }
  };
  return (
    <Sheet onClose={onClose} labelledBy="supplier-form-title">
      <div className="sheet__head">
        <h2 id="supplier-form-title">{t(lang, 'khata.entryTitle')}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'common.close')}>×</button>
      </div>
      <form onSubmit={submit} className="form-stack">
        <span className="field-label">{t(lang, 'khata.direction')}</span>
        <div className="type-toggle" role="group" aria-label={t(lang, 'khata.direction')}>
          {SUPPLIER_TYPES.map((item) => (
            <button key={item.type} type="button"
              className={`type-toggle__item${type === item.type ? ' is-active' : ''} type-toggle__item--${item.type}`}
              aria-pressed={type === item.type}
              onClick={() => { feedback.tap(); setType(item.type); setError(''); }}>
              {t(lang, item.key)}
            </button>
          ))}
        </div>
        <label className="field-label" htmlFor="supplier-amount">{t(lang, 'khata.amount')}</label>
        <div className="amount-input">
          <span className="amount-input__rupee">₹</span>
          <input id="supplier-amount" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 9)); setError(''); }} inputMode="numeric" placeholder="0" autoComplete="off" />
        </div>
        <label className="field-label" htmlFor="supplier-note">{t(lang, 'confirm.note')}</label>
        <input id="supplier-note" className="plain-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={t(lang, 'confirm.notePlaceholder')} />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button type="submit" className="btn btn--primary btn--lg btn--full">{t(lang, 'khata.saveEntry')}</button>
      </form>
    </Sheet>
  );
}

function SupplierDetail({ supplier, lang, onAdd }) {
  const { ledger, version } = useApp();
  const events = useMemo(() => {
    try { return (ledger?.getSupplierEvents?.() || []).filter((e) => e.data?.supplierId === supplier.id).slice().reverse(); }
    catch { return []; }
  }, [ledger, supplier.id, version]);

  const sum = (type) => events.filter((e) => e.type === type).reduce((n, e) => n + (e.data?.amount || 0), 0);
  const purchased = sum('purchase');
  const paid = sum('payment');

  return (
    <div className="screen khata khata--detail">
      <header className="screen__top">
        <button type="button" className="icon-btn" onClick={() => navigate('/khata')} aria-label={t(lang, 'common.back')}>
          <ArrowLeft size={22} />
        </button>
        <div><h1>{supplier.name}</h1><p className="small muted">{t(lang, 'khata.subtitle')}</p></div>
        <button type="button" className="icon-btn" onClick={onAdd} aria-label={t(lang, 'khata.addEntry')}><Plus size={22} /></button>
      </header>

      <section className="khata__hero">
        <div className="khata__balance">
          <span className="small muted">{t(lang, 'khata.payable')}</span>
          <strong className="num num--xl">{rupees(supplier.payable)}</strong>
        </div>
        <div className="khata__totals">
          <div><span className="small muted">{t(lang, 'khata.purchase')}</span><span className="small num">{rupees(purchased)}</span></div>
          <div><span className="small muted">{t(lang, 'khata.payment')}</span><span className="small num">{rupees(paid)}</span></div>
        </div>
      </section>

      <section className="khata__events">
        <h2 className="section-head">{t(lang, 'khata.entries')}</h2>
        {events.length === 0 ? (
          <p className="muted small">{t(lang, 'khata.noEntries')}</p>
        ) : (
          <ul className="history-list">
            {events.map((event) => (
              <li key={event.id} className="history-row">
                <span className={`history-row__dot history-row__dot--${event.type}`} aria-hidden="true" />
                <div className="history-row__main">
                  <strong>{t(lang, `khata.${event.type}`)}</strong>
                  <span className="small muted">{dayLabel(event.at, lang, t)}{event.data?.note ? ` · ${event.data.note}` : ''}</span>
                </div>
                <span className="num">{event.type === 'purchase' ? '+' : '−'}{rupees(event.data?.amount || 0)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn--primary btn--lg btn--full" onClick={onAdd}>
        <Plus size={19} /> {t(lang, 'khata.addEntry')}
      </button>
    </div>
  );
}

export default function Suppliers({ param, lang }) {
  const { ledger, version, appendSupplier, notify } = useApp();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const suppliers = useMemo(() => {
    try { return ledger?.getSuppliers?.() || []; } catch { return []; }
  }, [ledger, version]);

  const selected = param ? suppliers.find((s) => s.id === param) : null;

  const handleAdd = ({ supplierId, type, amount, note }) => {
    appendSupplier(type, { supplierId, amount, ...(note ? { note } : {}) });
    feedback.success();
    notify(t(lang, 'khata.saved'), 'ok');
  };

  if (param) {
    if (!selected) {
      return (
        <div className="screen">
          <header className="screen__top">
            <button type="button" className="icon-btn" onClick={() => navigate('/khata')} aria-label={t(lang, 'common.back')}><ArrowLeft size={22} /></button>
            <h1>{t(lang, 'khata.title')}</h1>
          </header>
          <p className="muted">{t(lang, 'khata.noSupplier')}</p>
        </div>
      );
    }
    return (
      <>
        <SupplierDetail supplier={selected} lang={lang} onAdd={() => setEditing(selected)} />
        {editing ? <SupplierForm lang={lang} supplier={editing} onClose={() => setEditing(null)} onSubmit={handleAdd} /> : null}
      </>
    );
  }

  const totalPayable = suppliers.reduce((n, s) => n + Math.max(0, s.payable || 0), 0);

  return (
    <div className="screen khata">
      <header className="screen__top">
        <div><h1>{t(lang, 'khata.title')}</h1><p className="small muted">{t(lang, 'khata.all')} · {suppliers.length}</p></div>
      </header>

      <section className="khata__hero">
        <span className="small muted">{t(lang, 'khata.payableToSuppliers')}</span>
        <strong className="num num--hero">{rupees(totalPayable)}</strong>
      </section>

      <ul className="supplier-list">
        {suppliers.map((s) => (
          <li key={s.id}>
            <a className="supplier-row" href={`#/khata/${encodeURIComponent(s.id)}`} onClick={() => feedback.tap()}>
              <div className="supplier-row__main">
                <strong>{s.name}</strong>
                <span className="small muted">{t(lang, 'khata.payable')}</span>
              </div>
              <span className="num num--lg">{rupees(s.payable)}</span>
              <ChevronRight size={18} className="supplier-row__chevron" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
