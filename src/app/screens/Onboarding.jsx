import React, { useMemo, useState } from 'react';
import {
  ArrowRight, Check, Mic, Store, Lock, Sparkles, Volume2, ShieldCheck, Delete
} from 'lucide-react';
import { useApp } from '../store.jsx';
import { LANGUAGES, t } from '../lib/i18n.js';
import { hashPin } from '../lib/settings.js';
import { requestMicPermission, speechRecognitionSupport, speak } from '../lib/speech.js';
import { feedback } from '../lib/feedback.js';
import LanguageToggle from '../components/LanguageToggle.jsx';

const TOTAL = 6;

const TUTORIAL = [
  { title: 'onboarding.tutorialStep1Title', body: 'onboarding.tutorialStep1Body', exampleKey: 'onboarding.tutorialStep1Body' },
  { title: 'onboarding.tutorialStep2Title', body: 'onboarding.tutorialStep2Body', exampleKey: 'onboarding.tutorialStep2Body' },
  { title: 'onboarding.tutorialStep3Title', body: 'onboarding.tutorialStep3Body', exampleKey: 'onboarding.tutorialStep3Body' }
];

function StepDots({ step }) {
  return (
    <div className="step-dots" aria-hidden="true">
      {Array.from({ length: TOTAL }, (_, i) => (
        <span key={i} className={`step-dots__dot${i < step ? ' is-done' : ''}${i === step - 1 ? ' is-current' : ''}`} />
      ))}
    </div>
  );
}

export default function Onboarding({ onFinish }) {
  const { completeOnboarding } = useApp();
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState('hi');
  const [shopName, setShopName] = useState('');
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [micState, setMicState] = useState(speechRecognitionSupport() ? 'idle' : 'unsupported');
  const [tutorialIndex, setTutorialIndex] = useState(0);

  const lang = language;
  const stepLabel = useMemo(() => t(lang, 'common.stepOf', { step: Math.min(step, TOTAL), total: TOTAL }), [lang, step]);

  const next = () => {
    feedback.tap();
    if (step === 4) {
      if (!/^\d{4}$/.test(pin)) {
        setPinError(t(lang, 'onboarding.pinError'));
        feedback.error();
        return;
      }
      setPinError('');
    }
    setStep((s) => Math.min(TOTAL + 1, s + 1));
  };

  const back = () => {
    feedback.tap();
    setPinError('');
    setStep((s) => Math.max(1, s - 1));
  };

  const allowMic = async () => {
    feedback.tap();
    setMicState('asking');
    const result = await requestMicPermission();
    setMicState(result);
    if (result === 'granted') feedback.success();
  };

  const finish = () => {
    feedback.success();
    const patch = {
      language,
      shopName: shopName.trim() || t(lang, 'app.shopFallback'),
      pinHash: hashPin(pin),
      pin,
      micGranted: micState === 'granted'
    };
    Promise.resolve(completeOnboarding(patch)).catch(() => {});
    onFinish?.({ ...patch, pin: undefined });
  };

  return (
    <div className="onboarding" lang={lang}>
      <div className="onboarding__paper" aria-hidden="true" />

      <header className="onboarding__top">
        <span className="brand-mark">
          <span className="brand-mark__dot" /> {t(lang, 'app.name')}
        </span>
        <LanguageToggle value={language} onChange={setLanguage} />
      </header>

      <div className="onboarding__progress">
        <StepDots step={step} />
        <span className="small muted">{stepLabel}</span>
      </div>

      {step === 1 ? (
        <section className="onboarding__body onboarding__body--hero">
          <div className="hero-stamp">
            <Sparkles size={26} strokeWidth={1.8} />
          </div>
          <p className="eyebrow">{t(lang, 'onboarding.welcomeKicker')}</p>
          <h1 className="onboarding__title">{t(lang, 'onboarding.welcomeTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.welcomeBody')}</p>
          <div className="chat-demo" aria-hidden="true">
            <div className="chat-demo__bubble chat-demo__bubble--user">“Ramesh ka 340 udhaar”</div>
            <div className="chat-demo__bubble chat-demo__bubble--app">
              <Check size={16} /> Ramesh · ₹340 · Udhaar
            </div>
          </div>
          <div className="onboarding__actions">
            <button type="button" className="btn btn--primary btn--lg btn--full" onClick={next}>
              <span>{t(lang, 'onboarding.getStarted')}</span>
              <ArrowRight size={22} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="onboarding__body">
          <p className="eyebrow">{t(lang, 'lang.choose')}</p>
          <h1 className="onboarding__title">{t(lang, 'onboarding.languageTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.languageBody')}</p>
          <div className="language-cards">
            {LANGUAGES.map((item) => (
              <button
                key={item.code}
                type="button"
                className={`language-card${language === item.code ? ' is-active' : ''}`}
                onClick={() => { feedback.tap(); setLanguage(item.code); }}
              >
                <span className="language-card__script">{item.short}</span>
                <span className="language-card__label">{item.label}</span>
                {language === item.code ? <span className="language-card__check"><Check size={18} /></span> : null}
              </button>
            ))}
          </div>
          <div className="onboarding__actions">
            <button type="button" className="btn btn--primary btn--lg btn--full" onClick={next}>
              {t(lang, 'common.next')} <ArrowRight size={21} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="onboarding__body">
          <div className="step-icon"><Store size={26} /></div>
          <h1 className="onboarding__title">{t(lang, 'onboarding.shopTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.shopBody')}</p>
          <input
            id="shop-name"
            className="big-input"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder={t(lang, 'onboarding.shopPlaceholder')}
            aria-label={t(lang, 'onboarding.shopTitle')}
            maxLength={60}
            autoComplete="organization"
          />
          <div className="onboarding__actions onboarding__actions--row">
            <button type="button" className="btn btn--ghost" onClick={back}>{t(lang, 'common.back')}</button>
            <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={next}>
              {t(lang, 'common.next')} <ArrowRight size={21} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <section className="onboarding__body">
          <div className="step-icon"><Lock size={26} /></div>
          <h1 className="onboarding__title">{t(lang, 'onboarding.pinTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.pinBody')}</p>

          <div className="pin-display" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`pin-display__dot${pin.length > i ? ' is-filled' : ''}`} />
            ))}
          </div>

          <label className="sr-only" htmlFor="pin-input">{t(lang, 'onboarding.pinTitle')}</label>
          <input
            id="pin-input"
            className="pin-native"
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4)); setPinError(''); }}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="new-password"
            maxLength={4}
          />

          <div className="pin-pad" role="group" aria-label={t(lang, 'onboarding.pinTitle')}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
              <button key={digit} type="button" className="pin-key" onClick={() => { feedback.tap(); setPin((p) => (p + digit).slice(0, 4)); setPinError(''); }}>
                {digit}
              </button>
            ))}
            <span className="pin-key pin-key--empty" />
            <button type="button" className="pin-key" onClick={() => { feedback.tap(); setPin((p) => (p + '0').slice(0, 4)); setPinError(''); }}>0</button>
            <button type="button" className="pin-key pin-key--soft" onClick={() => { feedback.tap(); setPin((p) => p.slice(0, -1)); setPinError(''); }} aria-label={t(lang, 'common.back')}>
              <Delete size={22} />
            </button>
          </div>

          {pinError ? <p className="form-error" role="alert">{pinError}</p> : null}
          <p className="small muted center">{t(lang, 'onboarding.pinNote')}</p>

          <div className="onboarding__actions onboarding__actions--row">
            <button type="button" className="btn btn--ghost" onClick={back}>{t(lang, 'common.back')}</button>
            <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={next} disabled={pin.length !== 4}>
              {t(lang, 'common.next')} <ArrowRight size={21} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 5 ? (
        <section className="onboarding__body">
          <div className={`step-icon${micState === 'granted' ? ' step-icon--green' : ''}`}>
            {micState === 'granted' ? <ShieldCheck size={27} /> : <Mic size={26} />}
          </div>
          <h1 className="onboarding__title">{t(lang, 'onboarding.micTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.micBody')}</p>

          <div className={`mic-status mic-status--${micState}`}>
            <span className="mic-status__icon"><Mic size={22} /></span>
            <span>
              {micState === 'granted' ? t(lang, 'onboarding.micAllowed')
                : micState === 'denied' ? t(lang, 'onboarding.micDenied')
                  : micState === 'unsupported' ? t(lang, 'onboarding.micUnsupported')
                    : micState === 'asking' ? t(lang, 'common.loading')
                      : t(lang, 'onboarding.micSkipped')}
            </span>
          </div>

          <div className="onboarding__actions">
            {micState !== 'granted' && micState !== 'unsupported' ? (
              <button type="button" className="btn btn--primary btn--lg btn--full" onClick={allowMic} disabled={micState === 'asking'}>
                <Mic size={21} /> {t(lang, 'onboarding.micAllow')}
              </button>
            ) : null}
            <button type="button" className="btn btn--secondary btn--lg btn--full" onClick={next}>
              {micState === 'granted' ? t(lang, 'common.next') : t(lang, 'common.notNow')}
            </button>
          </div>
        </section>
      ) : null}

      {step === 6 ? (
        <section className="onboarding__body onboarding__body--tutorial">
          <p className="eyebrow">{t(lang, 'onboarding.tutorialKicker')}</p>
          <h1 className="onboarding__title">{t(lang, 'onboarding.tutorialTitle')}</h1>
          <p className="onboarding__lead">{t(lang, 'onboarding.tutorialBody')}</p>

          <div className="tutorial-card" key={tutorialIndex}>
            <span className="tutorial-card__count">{tutorialIndex + 1} / 3</span>
            <h2>{t(lang, TUTORIAL[tutorialIndex].title)}</h2>
            <p className="tutorial-card__example">{t(lang, TUTORIAL[tutorialIndex].body)}</p>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => speak(t(lang, TUTORIAL[tutorialIndex].exampleKey).replace(/[“”]/g, ''), lang)}
            >
              <Volume2 size={18} /> {t(lang, 'onboarding.hearExample')}
            </button>
          </div>

          <div className="tutorial-dots" aria-hidden="true">
            {TUTORIAL.map((_, i) => (
              <span key={i} className={i === tutorialIndex ? 'is-active' : ''} />
            ))}
          </div>

          <p className="tutorial-hint small muted">{t(lang, 'onboarding.tutorialHint')}</p>

          <div className="onboarding__actions">
            {tutorialIndex < 2 ? (
              <button type="button" className="btn btn--primary btn--lg btn--full" onClick={() => { feedback.tap(); setTutorialIndex((i) => i + 1); }}>
                {t(lang, 'common.next')} <ArrowRight size={21} />
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--lg btn--full" onClick={finish}>
                <Mic size={22} /> {t(lang, 'onboarding.startUsing')}
              </button>
            )}
            <button type="button" className="btn btn--ghost" onClick={back}>{t(lang, 'common.back')}</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
