import React from 'react';
import { ShieldCheck, Link2 } from 'lucide-react';
import { upiLink } from '../lib/analytics.js';
import { fmt } from '../lib/ledger.js';

// Customer-facing page opened from a tracking link. Read-only snapshot.
export default function SharedView({ data }) {
  const link = upiLink({ upi: data.upi, shop: data.shop, amount: data.balance, note: `Khata ${data.name}` });
  return (
    <div className="app shared">
      <header><span className="brand"><span className="brand-mark">ഖ</span><span><b>{data.shop}</b><small>DIGITAL KHATA · TRACKING LINK</small></span></span></header>
      <main>
        <div className="welcome"><span className="eyebrow">NAMASTE</span><h1>{data.name} ji</h1><p>Aapka khata, ek nazar mein.</p></div>
        <div className="hero"><small>AAPKA BAAKI</small><strong>{fmt(Math.max(0, data.balance))}</strong>
          <small>{data.at ? 'Updated ' + new Date(data.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</small></div>
        {data.balance > 0 && data.upi && <a className="primary full paylink" href={link}><Link2 size={16} /> UPI se abhi bharein</a>}
        <section className="section"><div className="section-head"><h2>Len-den</h2></div>
          {data.entries.map((e, i) => (
            <div className="entry" key={i}>
              <div className={'entry-icon ' + e.type}>{e.type === 'udhaar' ? '+' : '−'}</div>
              <div className="entry-body"><b>{e.note || (e.type === 'udhaar' ? 'Udhaar' : 'Payment')}</b><span>{e.date}</span></div>
              <div className="entry-right"><b className={e.type}>{e.type === 'udhaar' ? '+' : '−'} {fmt(e.amount)}</b></div>
            </div>
          ))}
        </section>
        <p className="footnote"><ShieldCheck size={11} /> Yeh ek read-only snapshot hai. Payment ki confirmation dukaandaar khud karte hain.<br />Powered by Khata Saathi</p>
      </main>
    </div>
  );
}
