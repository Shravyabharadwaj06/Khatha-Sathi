import React, { useEffect, useState } from 'react';
import { Lock, Delete, ShieldCheck, Mic } from 'lucide-react';
import Sheet from './Sheet.jsx';
import { t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';
import { hashPin } from '../lib/settings.js';
import { createRecognizer, speechRecognitionSupport } from '../lib/speech.js';

const DIGIT_WORDS = {
  '0':'0','zero':'0','shunya':'0','sunya':'0','शून्य':'0','ಸೊನ್ನೆ':'0',
  '1':'1','one':'1','ek':'1','एक':'1','ಒಂದು':'1',
  '2':'2','two':'2','do':'2','दो':'2','ಎರಡು':'2',
  '3':'3','three':'3','teen':'3','तीन':'3','ಮೂರು':'3',
  '4':'4','four':'4','char':'4','chaar':'4','चार':'4','ನಾಲ್ಕು':'4',
  '5':'5','five':'5','paanch':'5','panch':'5','पांच':'5','ಐದು':'5',
  '6':'6','six':'6','chhe':'6','chhah':'6','छह':'6','ಆರು':'6',
  '7':'7','seven':'7','saat':'7','सात':'7','ಏಳು':'7',
  '8':'8','eight':'8','aath':'8','आठ':'8','ಎಂಟು':'8',
  '9':'9','nine':'9','nau':'9','नौ':'9','ಒಂಬತ್ತು':'9'
};

function digitsFromSpeech(text) {
  const raw = String(text || '').toLowerCase();
  const tokens = raw.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  let out = '';
  for (const tok of tokens) {
    if (/^\d$/.test(tok)) out += tok;
    else if (DIGIT_WORDS[tok]) out += DIGIT_WORDS[tok];
    else if (/^\d{4,6}$/.test(tok)) out += tok;
  }
  return out.slice(0, 4);
}

export default function PinGate({ lang, pinHash, title, onClose, onSuccess }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);

  const check = (value) => {
    if (value.length !== 4) return;
    if (hashPin(value) === pinHash) {
      feedback.success();
      onSuccess?.();
    } else {
      feedback.error();
      setError(t(lang, 'lock.wrong'));
      setPin('');
    }
  };

  useEffect(() => { if (pin.length === 4) check(pin); }, [pin]); // eslint-disable-line

  const add = (d) => { feedback.tap(); setError(''); setPin((p) => (p + d).slice(0, 4)); };

  const listen = () => {
    if (!speechRecognitionSupport()) return;
    setListening(true);
    const rec = createRecognizer({
      lang,
      onFinal: (text) => {
        setListening(false);
        const digits = digitsFromSpeech(text);
        if (digits.length === 4) { setPin(digits); }
        else setError(t(lang, 'pin.voiceHint'));
      },
      onError: () => { setListening(false); setError(t(lang, 'pin.voiceHint')); }
    });
    rec?.start?.();
  };

  return (
    <Sheet onClose={onClose} labelledBy="pin-gate-title">
      <div className="sheet__head">
        <h2 id="pin-gate-title"><Lock size={18} /> {title || t(lang, 'lock.enter')}</h2>
      </div>
      <div className="lock-card" style={{boxShadow:'none', padding:0}}>
        <div className="pin-display" aria-label={t(lang, 'lock.enter')}>
          {[0,1,2,3].map((i) => <span key={i} className={`pin-display__dot${pin.length>i?' is-filled':''}`} />)}
        </div>
        <div className="pin-pad" role="group" aria-label={t(lang, 'lock.enter')}>
          {[1,2,3,4,5,6,7,8,9].map((n) => <button key={n} type="button" className="pin-key" onClick={() => add(String(n))}>{n}</button>)}
          <button type="button" className="pin-key pin-key--soft" onClick={listen} aria-label={t(lang, 'pin.voice')} disabled={listening}><Mic size={20} /></button>
          <button type="button" className="pin-key" onClick={() => add('0')}>0</button>
          <button type="button" className="pin-key pin-key--soft" onClick={() => { feedback.tap(); setPin((p)=>p.slice(0,-1)); }} aria-label={t(lang, 'common.back')}><Delete size={22} /></button>
        </div>
        {listening ? <p className="small muted" role="status">{t(lang, 'pin.listening')}</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button type="button" className="btn btn--primary btn--full" onClick={() => check(pin)} disabled={pin.length !== 4}><ShieldCheck size={18} /> {t(lang, 'lock.unlock')}</button>
      </div>
    </Sheet>
  );
}
