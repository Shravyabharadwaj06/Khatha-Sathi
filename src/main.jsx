import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Home, Users, Mic, History, ArrowLeft, Search, Volume2, Check, X, ChevronRight, Languages,
  CalendarDays, Sparkles, Download, Trash2, RotateCcw, Send,
} from 'lucide-react';
import './style.css';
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

  // ---- small view helpers -------------------------------------------------
  const nav = (
    <nav>
      {[['/', Home, 'Home'], ['/customers', Users, 'Customers'], ['/voice', Mic, 'Voice Khata'], ['/history', History, 'History']].map(([p, I, n]) => (
        <button className={route === p ? 'active' : ''} onClick={() => go(p)} key={p}><I size={19} /><span>{n}</span></button>
      ))}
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
          <h3>LEN-DEN KA ITIHAAS</h3>
          {mine.slice(0, 6).map((e) => entryLine(e, true))}
          <button className="primary full" onClick={() => { setSelected(null); go('/voice'); }}><Mic size={18} /> Voice entry karein</button>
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
          <div className="overview">
            <div className="ring"><span>OUTSTANDING</span><strong>{fmt(stats.outstanding)}</strong><small>{stats.pending} khaate baaki</small></div>
            <div className="leader"><small>Sabse zyada baaki</small><b>{top?.name} <span>{fmt(top?.balance || 0)}</span></b><div className="bar"><i style={{ width: `${stats.outstanding ? Math.round(((top?.balance || 0) / stats.outstanding) * 100) : 0}%` }} /></div><small>{stats.customers} customers · {stats.customers - stats.pending} settled</small></div>
          </div>
          <div className="quick-stats">
            <button onClick={() => go('/customers')}><Users /><span><b>{stats.customers}</b><small>Total Customers</small></span><ChevronRight /></button>
            <button onClick={() => go('/history')}><History /><span><b>{todays.length}</b><small>Today's Transactions</small></span><ChevronRight /></button>
          </div>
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

      {route === '/voice' && (
        <main className="voice-page">
          <button className="back-link" onClick={() => go('/')}><ArrowLeft /> <span className="eyebrow">VOICE KHATA</span></button>
          <div className="voice-heading"><span className="eyebrow">BOLKAR LIKHEIN</span><h1>Bolkar Khata Likhein</h1><p>Tap the mic, or type a sentence.</p></div>

          {stage === 'idle' && (
            <>
              <div className="voice-control">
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
            <div className="listening"><div className="pulse"><Mic /></div><span className="eyebrow">I'M LISTENING...</span><p>Say a sale or a payment</p><button className="secondary" onClick={() => setStage('idle')}>Stop listening</button></div>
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
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
