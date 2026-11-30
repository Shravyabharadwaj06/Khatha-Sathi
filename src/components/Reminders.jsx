import React from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { overdueList, upiLink, reminderText, waLink } from '../lib/analytics.js';
import { fmt } from '../lib/ledger.js';

// One-tap WhatsApp reminders, sorted by how long the money has been pending.
export default function Reminders({ ledger, settings, phones = {}, onBack }) {
  const list = overdueList(ledger);
  const total = list.reduce((n, r) => n + r.balance, 0);
  const tone = (d) => (d >= 14 ? 'hot' : d >= 7 ? 'warm' : 'ok');
  const link = (r) => waLink(reminderText({
    name: r.name, amount: r.balance, shop: settings.shop,
    link: upiLink({ upi: settings.upi, shop: settings.shop, amount: r.balance, note: `Khata ${r.name}` }),
  }), phones[r.name]);
  return (
    <main>
      <button className="back-link" onClick={onBack}><ArrowLeft /> <span className="eyebrow">HOME</span></button>
      <div className="page-title"><span className="eyebrow">YAAD DILAYEIN</span><h1>Reminders</h1>
        <p>{list.length} grahak · {fmt(total)} baaki</p></div>
      {list.length === 0 && <p className="muted">Koi udhaar baaki nahi. 🎉</p>}
      {list.map((r) => (
        <div className="remind" key={r.name}>
          <span className="avatar">{r.name.slice(0, 2).toUpperCase()}</span>
          <span className="cust-main"><b>{r.name}</b><small className={'age ' + tone(r.days)}>{r.days === 0 ? 'Aaj ka udhaar' : `${r.days} din se baaki`}</small></span>
          <b className="amt">{fmt(r.balance)}</b>
          <a className="wa-mini" href={link(r)} target="_blank" rel="noreferrer" aria-label={`WhatsApp reminder to ${r.name}`}><Send size={14} /></a>
        </div>
      ))}
    </main>
  );
}
