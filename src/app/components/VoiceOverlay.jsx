import React, { useEffect, useRef, useState } from 'react';
import { Mic, X, Keyboard, Send, RotateCcw, Loader2 } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';

function Wave({ active }) {
  return (
    <div className={`voice-wave${active ? ' is-active' : ''}`} aria-hidden="true">
      {Array.from({ length: 19 }, (_, i) => (
        <i key={i} style={{ animationDelay: `${(i * 83) % 620}ms`, animationDuration: `${760 + ((i * 47) % 420)}ms` }} />
      ))}
    </div>
  );
}

export default function VoiceOverlay({
  lang,
  state = 'listening',
  transcript = '',
  error = '',
  question = '',
  choices = [],
  onChoice,
  onCancel,
  onRetry,
  onTypedSubmit
}) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (typing) inputRef.current?.focus();
  }, [typing]);

  useEffect(() => {
    if (state === 'error') setTyping(true);
    if (state !== 'error') setTyping(false);
  }, [state]);

  const submit = (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    feedback.tap();
    onTypedSubmit(value);
    setText('');
  };

  const listening = state === 'listening';
  const thinking = state === 'thinking';
  const clarifying = state === 'clarify';

  return (
    <div className={`voice-overlay voice-overlay--${state}`} role="dialog" aria-modal="true" aria-label={t(lang, 'voice.speakNow')}>
      <div className="voice-overlay__top">
        <span className="voice-overlay__brand">{t(lang, 'app.name')}</span>
        <button type="button" className="icon-btn icon-btn--invert" onClick={onCancel} aria-label={t(lang, 'voice.cancel')}>
          <X size={24} />
        </button>
      </div>

      <div className="voice-overlay__center">
        <div className={`voice-orb${listening ? ' is-listening' : ''}${thinking ? ' is-thinking' : ''}`}>
          <span className="voice-orb__pulse voice-orb__pulse--one" aria-hidden="true" />
          <span className="voice-orb__pulse voice-orb__pulse--two" aria-hidden="true" />
          {thinking ? <Loader2 size={42} className="spin" aria-hidden="true" /> : <Mic size={42} strokeWidth={2.2} aria-hidden="true" />}
        </div>

        <p className="voice-overlay__state">
          {listening
            ? t(lang, 'voice.listening')
            : thinking
              ? t(lang, 'voice.thinking')
              : clarifying
                ? t(lang, 'gate.clarifyTitle')
                : t(lang, 'voice.retry')}
        </p>

        {listening ? <Wave active /> : null}

        <div className={`voice-transcript${transcript ? ' has-text' : ''}`} aria-live="polite">
          {clarifying && question
            ? <span className="voice-question">{question}</span>
            : transcript || (state === 'error' ? error : t(lang, 'voice.example'))}
        </div>

        {clarifying && choices.length ? (
          <div className="voice-choices" role="group" aria-label={t(lang, 'gate.clarifyTitle')}>
            {choices.map((choice) => (
              <button
                key={`${choice.kind}-${choice.value}`}
                type="button"
                className="voice-choice"
                onClick={() => { feedback.tap(); onChoice?.(choice); }}
              >
                {choice.label}
              </button>
            ))}
          </div>
        ) : null}

        {state === 'error' || clarifying ? (
          <div className="voice-overlay__actions">
            <button type="button" className="voice-ghost-btn" onClick={onRetry}>
              <RotateCcw size={18} /> {t(lang, 'voice.tryAgain')}
            </button>
            <button type="button" className="voice-ghost-btn" onClick={() => setTyping(true)}>
              <Keyboard size={18} /> {t(lang, 'voice.typeInstead')}
            </button>
          </div>
        ) : (
          <p className="voice-overlay__hint">
            {listening ? t(lang, 'voice.listeningHint') : t(lang, 'voice.listeningHint')}
          </p>
        )}

        {!typing && (listening || clarifying) ? (
          <button type="button" className="voice-type-link" onClick={() => { feedback.tap(); setTyping(true); }}>
            <Keyboard size={17} /> {t(lang, 'voice.typeInstead')}
          </button>
        ) : null}
      </div>

      {typing ? (
        <form className="voice-typed" onSubmit={submit}>
          <label className="sr-only" htmlFor="voice-typed-input">{t(lang, 'voice.typeInstead')}</label>
          <input
            id="voice-typed-input"
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(lang, 'voice.typePlaceholder')}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" className="voice-send" aria-label={t(lang, 'voice.sendTyped')} disabled={!text.trim()}>
            <Send size={21} />
          </button>
        </form>
      ) : (
        <button type="button" className="voice-cancel-link" onClick={onCancel}>
          {t(lang, 'voice.tapToCancel')}
        </button>
      )}
    </div>
  );
}
