import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Home, Users, Mic, History, ArrowLeft, Search, Volume2, Check, X, ChevronRight, Languages,
  CalendarDays, Sparkles, Download, Trash2, RotateCcw, Send, Wallet, ArrowDownLeft, ArrowUpRight, Bell, Upload, FileText, Share2, Zap,
} from 'lucide-react';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/600.css';
import './style.css';
import './theme.css';
import { CashflowChart, Gauge } from './components/Charts.jsx';
import CollectSheet from './components/CollectSheet.jsx';
import Reminders from './components/Reminders.jsx';
import SharedView from './components/SharedView.jsx';
import { cashflow, recoveryPct, statementText, waLink, cleanPhone, overdueList, shareUrl, decodeShare } from './lib/analytics.js';
import { parseCommand } from './lib/nluParser.js';
import { amountToSpeech } from './lib/numberParser.js';
import {
  loadState, saveState, resetState, addEntry, deleteEntry, customerRows, summary, balanceOf, toCSV, fmt, formatDate,
} from './lib/ledger.js';
import { voiceStatus, listen, speak, LANGS } from './lib/speech.js';

const DEMO_COMMANDS = [
  ['Ramesh ka 340 udhaar.', 'UDHAAR'], ['Suresh ne 200 rupaye diye.', 'PAYMENT'], ['Ramesh ka total kitna hai?', 'BALANCE'],
  ['Lakshmi ka teen sau chalis udhaar atta aur tel ke liye', 'HINGLISH'], ['Priya ne dedh sau diye', 'HINGLISH'],
  ['Kavitha ka 250 udhaar', 'NEW CUSTOMER'],
];

function dayTag(date, today, yesterday, twoAgo) {
  return date === today ? 'AAJ' : date === yesterday ? 'KAL' : date === twoAgo ? 'PARSO' : '·';
}

function CountUp({ value }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setV(value);
    let raf; const t0 = performance.now(), from = 0;
    const tick = (t) => { const k = Math.min(1, (t - t0) / 900); setV(Math.round(from + (value - from) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmt(v)}</>;
}

const Wave = ({ live }) => <div className={'wave' + (live ? ' live' : '')} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 97) % 700}ms`, animationDuration: `${800 + (i * 53) % 500}ms` }} />)}</div>;

function App() {
  const [route, setRoute] = useState(location.pathname);
  const [ledger, setLedger] = useState(loadState);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [stage, setStage] = useState('idle'); // idle | listening | review
  const [draft, setDraft] = useState(null);
  const [typed, setTyped] = useState('');
  const [language, setLanguage] = useState('हिंदी');
  const [speakBack, setSpeakBack] = useState(true);
  const [toast, setToast] = useState('');
  const status = useMemo(voiceStatus, []);
  const [collect, setCollect] = useState(null); // null | customer name | ''
  const [range, setRange] = useState(7);
  const [settings, setSettings] = useState(() => { try { return JSON.parse(localStorage.getItem('khata-shop')) || { shop: 'Khata Saathi Store', upi: 'khatasaathi@upi' }; } catch { return { shop: 'Khata Saathi Store', upi: 'khatasaathi@upi' }; } });
  const [phones, setPhones] = useState(() => { try { return JSON.parse(localStorage.getItem('khata-phones')) || {}; } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem('khata-phones', JSON.stringify(phones)); } catch { /* ignore */ } }, [phones]);
  useEffect(() => { try { localStorage.setItem('khata-shop', JSON.stringify(settings)); } catch { /* ignore */ } }, [settings]);

  useEffect(() => saveState(ledger), [ledger]);
  useEffect(() => {
    const onPop = () => { setRoute(location.pathname); setSelected(null); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const notify = (t) => { setToast(t); setTimeout(() => setToast(''), 2600); };
  const go = (p) => { history.pushState({}, '', p); setRoute(p); setSelected(null); setStage('idle'); window.scrollTo(0, 0); };

  const now = new Date();
  const today = formatDate(now);
  const ago = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return formatDate(d); };
  const rows = useMemo(() => customerRows(ledger), [ledger]);
  const stats = useMemo(() => summary(ledger), [ledger]);
  const shown = ledger.entries.filter((e) => filter === 'all' || e.type === filter);
  const todays = ledger.entries.filter((e) => e.date === today);
  const top = rows[0];
  const flow = useMemo(() => cashflow(ledger, range), [ledger, range]);
  const pct = recoveryPct(stats);
  const late = useMemo(() => overdueList(ledger).filter((r) => r.days >= 7), [ledger]);
  const lateTotal = late.reduce((n, r) => n + r.balance, 0);

  // ---- voice / text command flow --------------------------------------------
  function handleCommand(text) {
    const parsed = parseCommand(text, ledger.customers);
    setDraft(parsed);
    setStage('review');
    if (parsed.intent === 'balance' && parsed.customer && speakBack) {
      speak(`${parsed.customer} ka balance ${amountToSpeech(balanceOf(ledger, parsed.customer))} hai`, language);
    }
  }

  function startListening() {
    setStage('listening');
    const stop = listen(language, {
      onResult: (alts) => {
        const best = alts.map((t) => parseCommand(t, ledger.customers)).sort((a, b) => b.confidence - a.confidence)[0];
        setDraft(best);
        setStage('review');
      },
      onError: () => { setStage('idle'); notify('Could not hear that. Try again or type the command.'); },
      onEnd: () => setStage((s) => (s === 'listening' ? 'idle' : s)),
    });
    if (!stop) { setStage('idle'); notify('Mic is not supported here. Type a command below.'); }
  }

  function submitTyped(e) {
    e.preventDefault();
    if (typed.trim()) { handleCommand(typed); setTyped(''); }
  }

  const patchDraft = (p) => setDraft((d) => ({ ...d, ...p, issues: [] }));
  const draftValid = draft && draft.customer?.trim() && draft.amount > 0 && ['udhaar', 'payment'].includes(draft.intent);

  function save() {
    if (!draftValid) return notify('Customer, amount aur type check karein.');
    try {
      setLedger((l) => addEntry(l, { customer: draft.customer.trim(), amount: Number(draft.amount), type: draft.intent, note: draft.note }));
      if (speakBack) speak(`${draft.customer} ka ${amountToSpeech(draft.amount)} ${draft.intent === 'udhaar' ? 'udhaar' : 'payment'} likh diya`, language);
      setStage('idle');
      notify('Khata mein likh diya');
    } catch { notify('Entry save nahi ho paayi.'); }
  }

  function remove(id) {
    setLedger((l) => deleteEntry(l, id));
    notify('Entry hata di');
  }

  function exportCSV() {
    const url = URL.createObjectURL(new Blob([toCSV(ledger)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `khata-${today.replace(/\//g, '-')}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ledger, phones, settings })], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `khata-backup-${today.replace(/\//g, '-')}.json` }).click();
    URL.revokeObjectURL(url);
  }
  function restore(file) {
    if (!file) return;
    file.text().then((t) => {
      const d = JSON.parse(t);
      if (!Array.isArray(d.ledger?.customers) || !Array.isArray(d.ledger?.entries)) throw new Error('bad');
      setLedger(d.ledger); setPhones(d.phones || {}); if (d.settings?.shop) setSettings(d.settings);
      notify('Backup restore ho gaya');
    }).catch(() => notify('Yeh valid backup file nahi hai.'));
  }

  // ---- small view helpers -------------------------------------------------
  const nav = (
    <nav>
      {[['/', Home, 'Home'], ['/customers', Users, 'Customers']].map(([p, I, n]) => (
        <button className={route === p ? 'active' : ''} onClick={() => go(p)} key={p}><I size={19} /><span>{n}</span></button>
      ))}
      <button className="fab" aria-label="Voice khata" onClick={() => go('/voice')}><Mic size={26} /></button>
      <button onClick={() => setCollect('')}><Wallet size={19} /><span>Collect</span></button>
      <button className={route === '/history' ? 'active' : ''} onClick={() => go('/history')}><History size={19} /><span>History</span></button>
    </nav>
  );

  const entryLine = (e, deletable) => (
    <div className="entry" key={e.id}>
      <div className={'entry-icon ' + e.type}>{e.type === 'udhaar' ? '+' : '−'}</div>
      <div className="entry-body"><b>{e.customer}</b><span>{e.note}</span></div>
      <div className="entry-right">
        <b className={e.type}>{e.type === 'udhaar' ? '+' : '−'} {fmt(e.amount)}</b>
        <small>{e.time} · {e.type === 'udhaar' ? 'UDHAAR' : 'PAYMENT'}</small>
      </div>
      {deletable && <button className="del-btn" aria-label="Delete entry" onClick={() => remove(e.id)}><Trash2 size={14} /></button>}
    </div>
  );

  function shareTrack(name, balance, mine) {
    const url = shareUrl(location.origin, { shop: settings.shop, upi: settings.upi, name, balance, entries: mine });
    const text = `Namaste ${name} ji, ${settings.shop} ke khate ka live-style link: ${url}`;
    if (navigator.share) navigator.share({ title: 'Khata link', text, url }).catch(() => {});
    else window.open(waLink(text, phones[name]), '_blank');
    navigator.clipboard?.writeText(url).then(() => notify('Link copy ho gaya'), () => {});
  }

  function customerSheet(name) {
    const row = rows.find((r) => r.name === name);
    if (!row) return null;
    const mine = ledger.entries.filter((e) => e.customer === name);
    return (
      <div className="veil" onClick={() => setSelected(null)}>
        <section className="sheet" onClick={(e) => e.stopPropagation()}>
          <button className="close" onClick={() => setSelected(null)}><X /></button>
          <div className="avatar">{name.slice(0, 2).toUpperCase()}</div>
          <h2>{name}</h2>
          <button className="sound" onClick={() => { speak(`${name} ka balance ${amountToSpeech(row.balance)} hai`, language); notify(`${name} ka balance ${fmt(row.balance)} hai`); }}><Volume2 /> Balance suniye</button>
          <div className="balance-panel"><small>TOTAL UDHAAR</small><strong>{fmt(row.balance)}</strong><span>{mine.length} entries</span></div>
          <label className="field phone">PHONE (WhatsApp ke liye)<input inputMode="tel" placeholder="10 digit number" value={phones[name] || ''} onChange={(e) => setPhones((p) => ({ ...p, [name]: e.target.value }))} /></label>
          <button className="primary full" onClick={() => shareTrack(name, row.balance, mine)}><Share2 size={15} /> Tracking link bhejein</button>
          <a className="secondary full stmt" href={waLink(statementText({ name, entries: mine, balance: row.balance, shop: settings.shop }), phones[name])} target="_blank" rel="noreferrer"><FileText size={15} /> Statement WhatsApp karein{cleanPhone(phones[name]) ? '' : ' (number chunein)'}</a>
          <h3>LEN-DEN KA ITIHAAS</h3>
          {mine.slice(0, 6).map((e) => entryLine(e, true))}
          {row.balance > 0 && <button className="primary full" onClick={() => { setSelected(null); setCollect(name); }}><Wallet size={18} /> Collect payment</button>}
          <button className="secondary full" onClick={() => { setSelected(null); go('/voice'); }}><Mic size={18} /> Voice entry karein</button>
        </section>
      </div>
    );
  }

  const grouped = shown.reduce((o, e) => { (o[e.date] ??= []).push(e); return o; }, {});

  return (
    <div className="app">
      <header>
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); go('/'); }}>
          <span className="brand-mark">ഖ</span>
          <span><b>Khata Saathi</b><small>ಖಾತಾ ಸಾಥಿ · DIGITAL KHATA</small></span>
        </a>
        <button className="icon-btn" aria-label="Read total" onClick={() => { speak(`Aaj ka total udhaar ${amountToSpeech(stats.outstanding)}`, language); notify('Total udhaar ' + fmt(stats.outstanding)); }}><Volume2 /></button>
      </header>

      {route === '/' && (
        <main className="home">
          <div className="welcome">
            <span className="eyebrow">{now.toLocaleDateString('en-IN', { weekday: 'long' }).toUpperCase()} · {today}</span>
            <h1>Namaste!</h1><p>Your digital khata, always within reach.</p>
          </div>
          <div className="hero">
            <small>AAPKO MILENGE · {stats.pending} KHAATE BAAKI</small>
            <strong><CountUp value={stats.outstanding} /></strong>
            <div className="flow">
              <div><small><ArrowUpRight size={11} /> UDHAAR DIYA</small><b>{fmt(stats.given)}</b></div>
              <div><small><ArrowDownLeft size={11} /> PAYMENT MILA</small><b>{fmt(stats.received)}</b></div>
            </div>
          </div>
          <div className="actions">
            <button onClick={() => go('/voice')}><Mic size={20} />Voice</button>
            <button onClick={() => setCollect(top?.balance ? top.name : '')}><Wallet size={20} />Collect</button>
            <button onClick={() => go('/customers')}><Users size={20} />Customers</button>
            <button onClick={() => go('/reminders')}><Bell size={20} />Reminders</button>
          </div>
          {late.length > 0 && (
            <button className="insight" onClick={() => go('/reminders')}>
              <span className="ins-ic"><Zap size={18} /></span>
              <span><b>{fmt(lateTotal)} atka hua hai</b><small>{late.length} grahak 7+ din se baaki · sabse purana {late[0].name} ({late[0].days} din)</small></span>
              <ChevronRight size={16} />
            </button>
          )}
          <section className="panel">
            <div className="section-head"><div><span className="eyebrow">CASH FLOW</span><h2>Udhaar vs Payment</h2></div>
              <div className="seg">{[7, 30].map((d) => <button key={d} className={range === d ? 'on' : ''} onClick={() => setRange(d)}>{d} din</button>)}</div></div>
            <CashflowChart key={range} data={flow} />
            <div className="legend"><span><i style={{ background: '#f5b454' }} />Udhaar diya</span><span><i style={{ background: '#34d399' }} />Payment mila</span></div>
          </section>
          <section className="panel health">
            <Gauge pct={pct} />
            <p><span className="eyebrow">COLLECTION HEALTH</span><br /><b>{fmt(stats.received)}</b> wapas aaya <b>{fmt(stats.given)}</b> udhaar mein se.<br />Sabse pehle <b>{top?.name}</b> ({fmt(top?.balance || 0)}) se maangein.</p>
          </section>
          <section className="voice-card">
            <div className="voice-copy"><span className="eyebrow">VOICE KHATA</span><h2>Bolkar Khata Likhein</h2><p>Just speak. We'll take care of the rest.</p><span className="langs">Hindi · English · Kannada voice</span></div>
            <button className="mic-orb" onClick={() => go('/voice')} aria-label="Open voice khata"><Mic /></button>
            <button className="demo-pill" onClick={() => { go('/voice'); handleCommand('Ramesh ka 340 udhaar'); }}>“Ramesh ka 340 udhaar” <ChevronRight size={15} /></button>
          </section>
          <section className="section">
            <div className="section-head"><div><span className="eyebrow">{today}</span><h2>Aaj ka len-den</h2></div><button className="text-btn" onClick={() => go('/history')}>Sab dekhein <ChevronRight size={16} /></button></div>
            {todays.length ? todays.slice(0, 4).map((e) => entryLine(e)) : <p className="muted">Aaj abhi tak koi entry nahi.</p>}
          </section>
          <p className="footnote">Data aapke browser mein save hota hai (localStorage).</p>
        </main>
      )}

      {route === '/customers' && (
        <main>
          <div className="page-title"><span className="eyebrow">GRAHAK KHATA</span><h1>Customers</h1><p>{rows.length} grahak · {fmt(stats.outstanding)} baaki</p></div>
          <label className="search"><Search /><input placeholder="Search customers" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <div className="mini-metrics"><div><small>TOTAL UDHAAR</small><b>{fmt(stats.outstanding)}</b></div><div><small>SETTLED</small><b>{stats.customers - stats.pending}</b></div></div>
          <div className="customer-list">
            {rows.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())).map((c) => (
              <button className="customer-row" key={c.name} onClick={() => setSelected(c.name)}>
                <span className="avatar">{c.name.slice(0, 2).toUpperCase()}</span>
                <span className="cust-main"><b>{c.name}</b><small>Last: {c.last}</small></span>
                <span className="cust-balance"><b>{fmt(c.balance)}</b><small>{c.balance ? 'BAAKI' : 'SETTLED'}</small></span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </main>
      )}

      {route === '/history' && (
        <main>
          <div className="page-title"><span className="eyebrow">KHATA LEDGER</span><h1>History</h1><p>{ledger.entries.length} entries · sab kuch ek jagah</p></div>
          <div className="history-summary">
            <div><small>UDHAAR DIYA</small><b>{fmt(stats.given)}</b><small>{ledger.entries.filter((e) => e.type === 'udhaar').length} entries</small></div>
            <div><small>PAYMENT MILA</small><b>{fmt(stats.received)}</b><small>{ledger.entries.filter((e) => e.type === 'payment').length} entries</small></div>
            <div className="remain"><small>ABHI BAAKI</small><b>{fmt(stats.outstanding)}</b></div>
          </div>
          <div className="filters">
            {[['all', 'Sab'], ['udhaar', 'Udhaar'], ['payment', 'Payment']].map(([f, l]) => (
              <button className={filter === f ? 'selected' : ''} onClick={() => setFilter(f)} key={f}>{l} {f === 'all' ? ledger.entries.length : ledger.entries.filter((e) => e.type === f).length}</button>
            ))}
          </div>
          <div className="tool-row">
            <button className="secondary" onClick={exportCSV}><Download size={14} /> Export CSV</button>
            <button className="secondary" onClick={backup}><Download size={14} /> Backup</button>
            <label className="secondary filebtn"><Upload size={14} /> Restore<input type="file" accept="application/json" hidden onChange={(e) => { restore(e.target.files[0]); e.target.value = ''; }} /></label>
            <button className="secondary" onClick={() => { if (confirm('Sample data wapas laayein? Aapki entries hat jaayengi.')) { setLedger(resetState()); notify('Demo data reset'); } }}><RotateCcw size={14} /> Reset demo</button>
          </div>
          <section className="timeline">
            {Object.entries(grouped).map(([date, items]) => (
              <div className="day-group" key={date}>
                <div className="date-label"><CalendarDays size={15} /><b>{date}</b><span>{dayTag(date, today, ago(1), ago(2))} · {items.length} entries</span></div>
                {items.map((e) => entryLine(e))}
              </div>
            ))}
          </section>
        </main>
      )}

      {route === '/reminders' && <Reminders ledger={ledger} settings={settings} phones={phones} onBack={() => go('/')} />}

      {route === '/voice' && (
        <main className="voice-page">
          <button className="back-link" onClick={() => go('/')}><ArrowLeft /> <span className="eyebrow">VOICE KHATA</span></button>
          <div className="voice-heading"><span className="eyebrow">BOLKAR LIKHEIN</span><h1>Bolkar Khata Likhein</h1><p>Tap the mic, or type a sentence.</p></div>

          {stage === 'idle' && (
            <>
              <div className="voice-control">
                <Wave />
                <button className="big-mic" onClick={startListening}><Mic size={30} /><span>Tap to speak</span></button>
                <div className="language-select"><Languages /><span>Speak in</span>
                  {Object.keys(LANGS).map((l) => <button className={language === l ? 'chosen' : ''} onClick={() => setLanguage(l)} key={l}>{l}</button>)}
                </div>
                <form className="type-row" onSubmit={submitTyped}>
                  <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="e.g. Ramesh ka teen sau udhaar" aria-label="Type a command" />
                  <button className="primary send" aria-label="Send"><Send size={16} /></button>
                </form>
                <small className="muted">{status.message}</small>
              </div>
              <section className="speech-setting">
                <div><span className="eyebrow">CONFIRMATION KI AWAAZ</span><h3>Read entries aloud</h3><p>{status.browserTTS ? 'Browser voice available' : 'Not supported in this browser'}</p></div>
                <div><button className={speakBack ? 'toggle on' : 'toggle'} onClick={() => setSpeakBack(true)}>On</button><button className={!speakBack ? 'toggle on' : 'toggle'} onClick={() => setSpeakBack(false)}>Off</button></div>
              </section>
              <section className="commands">
                <div className="section-head"><div><span className="eyebrow">TRY THESE</span><h2>Tap to test</h2></div><Sparkles size={18} /></div>
                {DEMO_COMMANDS.map(([t, k]) => <button className="command" onClick={() => handleCommand(t)} key={t}><span>“{t}”</span><small>{k}</small></button>)}
                <p className="muted">Understands Hinglish, Hindi, English and number words like “teen sau chaalis”.</p>
              </section>
            </>
          )}

          {stage === 'listening' && (
            <div className="listening"><Wave live /><div className="pulse"><Mic /></div><span className="eyebrow">I'M LISTENING...</span><p>Say a sale or a payment</p><button className="secondary" onClick={() => setStage('idle')}>Stop listening</button></div>
          )}

          {stage === 'review' && draft && (
            <section className="review">
              <span className="eyebrow">AAPNE KAHA</span>
              <blockquote>“ {draft.transcript} ”</blockquote>
              {draft.intent === 'balance' ? (
                <div className="balance-panel"><small>{draft.customer ? `${draft.customer} KA TOTAL BAAKI` : 'CUSTOMER NAHI MILA'}</small><strong>{draft.customer ? fmt(Math.max(0, balanceOf(ledger, draft.customer))) : '—'}</strong></div>
              ) : (
                <>
                  {draft.issues?.length > 0 && <div className="issue">{draft.issues.join(' · ')}. Neeche theek karein.</div>}
                  <div className="review-card">
                    <span className="eyebrow">READY TO SAVE</span>
                    <div className="edit-grid">
                      <label>CUSTOMER<input list="names" value={draft.customer || ''} onChange={(e) => patchDraft({ customer: e.target.value, known: ledger.customers.includes(e.target.value) })} /></label>
                      <datalist id="names">{ledger.customers.map((c) => <option key={c} value={c} />)}</datalist>
                      <label>AMOUNT (₹)<input type="number" min="1" inputMode="numeric" value={draft.amount || ''} onChange={(e) => patchDraft({ amount: Number(e.target.value) })} /></label>
                      <div className="type-toggle">
                        {['udhaar', 'payment'].map((t) => <button type="button" key={t} className={draft.intent === t ? 'on' : ''} onClick={() => patchDraft({ intent: t })}>{t === 'udhaar' ? 'Udhaar diya' : 'Payment mila'}</button>)}
                      </div>
                    </div>
                    <div className="review-meta"><span>DATE <b>{today}</b></span><span>GRAHAK <b>{draft.known ? 'Purana grahak' : 'Naya grahak'}</b></span></div>
                  </div>
                  <button className="primary full" onClick={save} disabled={!draftValid}><Check /> Khata mein likhein</button>
                </>
              )}
              <button className="cancel-btn" onClick={() => setStage('idle')}>{draft.intent === 'balance' ? 'Done' : 'Cancel'}</button>
            </section>
          )}
        </main>
      )}

      {nav}
      {selected && customerSheet(selected)}
      {collect !== null && <CollectSheet rows={rows} initial={collect} settings={settings} onSettings={setSettings}
        onPaid={(n, a) => setLedger((l) => addEntry(l, { customer: n, amount: a, type: 'payment', note: 'UPI payment' }))} onClose={() => setCollect(null)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

window.addEventListener('hashchange', () => location.reload());
const shared = decodeShare(location.hash);
createRoot(document.getElementById('root')).render(shared ? <SharedView data={shared} /> : <App />);
