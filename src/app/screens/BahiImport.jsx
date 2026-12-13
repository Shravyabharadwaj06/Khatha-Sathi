// Bahi import: photograph a paper ledger → OCR proposes entries → shopkeeper
// reviews every proposed entry (check each or all) before anything is saved.
// OCR is honest about being a best-effort tool: paste-text is always available,
// and nothing is committed until the review step.
import React, { useState, useRef } from 'react';
import { ArrowLeft, Upload, Image as ImageIcon, Keyboard, Check } from 'lucide-react';
import { useApp } from '../store.jsx';
import { t } from '../lib/i18n.js';
import { parseBahiText, matchProposed, checkBahiEntries } from '../lib/bahi.js';
import ReviewList from '../components/ReviewList.jsx';
import { feedback } from '../lib/feedback.js';
import { navigate } from '../lib/router.js';

export default function BahiImport({ lang }) {
  const { customers, append, addCustomer, notify } = useApp();
  const [stage, setStage] = useState('pick'); // pick | ocr | review | done
  const [text, setText] = useState('');
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const applyProposed = (rawText) => {
    const proposed = parseBahiText(rawText);
    const withMatch = proposed.map((e) => matchProposed(e, customers));
    const checked = checkBahiEntries(withMatch);
    setEntries(checked);
    setStage('review');
  };

  const handleFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      // Honest lazy import: tesseract.js is a heavy WASM-y dependency loaded only on demand.
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const ocr = data?.text || '';
      if (!ocr.trim()) {
        setError(t(lang, 'bahi.ocrEmpty'));
        setStage('pick');
      } else {
        applyProposed(ocr);
      }
    } catch (err) {
      setError(t(lang, 'bahi.ocrFailed'));
      setStage('pick');
    } finally {
      setBusy(false);
    }
  };

  const handlePasteSubmit = () => {
    const raw = text.trim();
    if (!raw) { setError(t(lang, 'bahi.emptyText')); return; }
    applyProposed(raw);
  };

  const handleConfirm = (kept) => {
    setBusy(true);
    let committed = 0;
    let failed = 0;
    for (const entry of kept) {
      try {
        let customerId = entry.customerId;
        if (!customerId) {
          const result = addCustomer({ name: entry.customerName });
          customerId = result.customer.id;
        }
        if (!Number.isInteger(entry.amount) || entry.amount < 1) throw new Error('bad amount');
        append(entry.type, {
          customerId,
          amount: entry.amount,
          note: 'Bahi import',
          source: 'bahi'
        });
        committed += 1;
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    feedback.success();
    notify(t(lang, 'bahi.committed', { ok: committed, failed }), committed > 0 ? 'ok' : 'error');
    setStage('done');
  };

  if (stage === 'review') {
    return (
      <div className="screen bahi">
        <header className="screen__top">
          <button type="button" className="icon-btn" onClick={() => setStage('pick')} aria-label={t(lang, 'common.back')}>
            <ArrowLeft size={22} />
          </button>
          <h1>{t(lang, 'bahi.reviewTitle')}</h1>
        </header>
        <ReviewList
          entries={entries}
          lang={lang}
          title={t(lang, 'bahi.reviewTitle')}
          confirmLabel={t(lang, 'bahi.confirmAll')}
          onConfirm={handleConfirm}
          onCancel={() => setStage('pick')}
          confirming={busy}
        />
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div className="screen bahi">
        <header className="screen__top">
          <button type="button" className="icon-btn" onClick={() => navigate('/')} aria-label={t(lang, 'common.back')}>
            <ArrowLeft size={22} />
          </button>
          <h1>{t(lang, 'bahi.title')}</h1>
        </header>
        <section className="bahi__done">
          <span className="bahi__done-icon"><Check size={40} /></span>
          <h2>{t(lang, 'bahi.doneTitle')}</h2>
          <p className="muted">{t(lang, 'bahi.doneBody')}</p>
          <button type="button" className="btn btn--primary btn--lg" onClick={() => { setStage('pick'); setText(''); setEntries([]); }}>
            {t(lang, 'bahi.importAnother')}
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="screen bahi">
      <header className="screen__top">
        <button type="button" className="icon-btn" onClick={() => navigate('/')} aria-label={t(lang, 'common.back')}>
          <ArrowLeft size={22} />
        </button>
        <h1>{t(lang, 'bahi.title')}</h1>
      </header>

      <p className="bahi__intro muted">{t(lang, 'bahi.intro')}</p>

      <button type="button" className="bahi__upload" onClick={() => fileRef.current?.click()} disabled={busy}>
        <ImageIcon size={34} />
        <span>{busy ? t(lang, 'bahi.scanning') : t(lang, 'bahi.upload')}</span>
        <span className="small muted">{t(lang, 'bahi.uploadHint')}</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="bahi__file"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
      />

      <div className="bahi__divider"><span>{t(lang, 'bahi.or')}</span></div>

      <div className="bahi__paste">
        <label className="field-label" htmlFor="bahi-text">{t(lang, 'bahi.pasteLabel')}</label>
        <textarea
          id="bahi-text"
          className="plain-input plain-input--area"
          rows={5}
          value={text}
          onChange={(e) => { setText(e.target.value); setError(''); }}
          placeholder={t(lang, 'bahi.pastePlaceholder')}
        />
        <button type="button" className="btn btn--secondary btn--lg btn--full" onClick={handlePasteSubmit} disabled={busy || !text.trim()}>
          <Keyboard size={19} /> {t(lang, 'bahi.analyzeText')}
        </button>
      </div>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
