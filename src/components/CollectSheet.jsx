import React, { useState } from 'react';
import { X, Check, Send, Link2 } from 'lucide-react';
import { upiLink, reminderText, waLink } from '../lib/analytics.js';
import { fmt } from '../lib/ledger.js';

// Generates a UPI link + WhatsApp reminder only. It does NOT process or verify money:
// the shopkeeper marks the payment as received manually.
export default function CollectSheet({ rows, initial, settings, onSettings, onPaid, onClose }) {
  const owing = rows.filter((r) => r.balance > 0);
  const [name, setName] = useState(initial || owing[0]?.name || '');
  const bal = rows.find((r) => r.name === name)?.balance || 0;
  const [amount, setAmount] = useState(bal);
  const [done, setDone] = useState(false);
  const pick = (n) => { setName(n); setAmount(rows.find((r) => r.name === n)?.balance || 0); };
  const link = upiLink({ upi: settings.upi, shop: settings.shop, amount, note: `Khata ${name}` });
  const text = reminderText({ name, amount, shop: settings.shop, link });
  const ok = name && amount > 0;

  return (
    <div className="veil" onClick={onClose}>
      <section className="sheet collect" onClick={(e) => e.stopPropagation()}>
        <button className="close" aria-label="Close" onClick={onClose}><X /></button>
        {done ? (
          <div className="success">
            <svg viewBox="0 0 52 52" className="tick"><circle cx="26" cy="26" r="24" /><path d="M14 27l8 8 16-17" /></svg>
            <h2>{fmt(amount)} mil gaye</h2>
            <p className="muted">{name} ka payment khata mein likh diya</p>
            <button className="primary full" onClick={onClose}>Done</button>
          </div>
        ) : (
          <>
            <span className="eyebrow">PAYMENT VASOOL KAREIN</span>
            <h2>Collect payment</h2>
            {owing.length === 0 ? <p className="muted">Koi udhaar baaki nahi. 🎉</p> : (
              <>
                <div className="chips">{owing.map((r) => <button key={r.name} className={name === r.name ? 'chip on' : 'chip'} onClick={() => pick(r.name)}>{r.name} · {fmt(r.balance)}</button>)}</div>
                <label className="field">AMOUNT (₹)<input type="number" min="1" value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} /></label>
                <div className="two">
                  <label className="field">SHOP KA NAAM<input value={settings.shop} onChange={(e) => onSettings({ ...settings, shop: e.target.value })} /></label>
                  <label className="field">UPI ID<input value={settings.upi} onChange={(e) => onSettings({ ...settings, upi: e.target.value })} /></label>
                </div>
                <code className="upi-link">{link}</code>
                <div className="two">
                  <a className={'primary' + (ok ? '' : ' off')} href={ok ? link : undefined}><Link2 size={15} /> UPI app kholein</a>
                  <a className={'primary wa' + (ok ? '' : ' off')} href={ok ? waLink(text) : undefined} target="_blank" rel="noreferrer"><Send size={15} /> WhatsApp reminder</a>
                </div>
                <button className="secondary full" disabled={!ok} onClick={() => { onPaid(name, amount); setDone(true); }}><Check size={15} /> Payment mil gaya — khata mein likhein</button>
                <p className="muted center">Sirf link aur message banta hai. Paisa verify nahi hota — aap khud confirm karein.</p>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
