import React from 'react';
import { LANGUAGES, t } from '../lib/i18n.js';
import { feedback } from '../lib/feedback.js';

export default function LanguageToggle({ value, onChange, full = false }) {
  return (
    <div className={`lang-toggle${full ? ' lang-toggle--full' : ''}`} role="group" aria-label={t(value, 'lang.choose')}>
      {LANGUAGES.map((language) => {
        const active = language.code === value;
        return (
          <button
            key={language.code}
            type="button"
            className={`lang-toggle__item${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => {
              if (!active) {
                feedback.tap();
                onChange(language.code);
              }
            }}
          >
            {full ? language.label : language.short}
          </button>
        );
      })}
    </div>
  );
}
