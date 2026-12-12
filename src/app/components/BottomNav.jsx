import React from 'react';
import { Home, Users, MessageCircleQuestion, BarChart3, Mic } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { routeHref } from '../lib/router.js';
import { feedback } from '../lib/feedback.js';

const ITEMS = [
  { key: 'home', path: '/', icon: Home, label: 'nav.home' },
  { key: 'customers', path: '/customers', icon: Users, label: 'nav.customers' },
  { key: 'ask', path: '/ask', icon: MessageCircleQuestion, label: 'nav.ask' },
  { key: 'reports', path: '/reports', icon: BarChart3, label: 'nav.reports' }
];

function NavItem({ item, active, lang }) {
  const Icon = item.icon;
  return (
    <a
      className={`nav-item${active ? ' is-active' : ''}`}
      href={routeHref(item.path)}
      aria-current={active ? 'page' : undefined}
      onClick={() => feedback.tap()}
    >
      <Icon size={23} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
      <span>{t(lang, item.label)}</span>
    </a>
  );
}

export default function BottomNav({ active, lang, onMic }) {
  const before = ITEMS.slice(0, 2);
  const after = ITEMS.slice(2);
  return (
    <nav className="bottom-nav" aria-label={t(lang, 'app.name')}>
      <div className="bottom-nav__side">
        {before.map((item) => (
          <NavItem key={item.key} item={item} active={active === item.key} lang={lang} />
        ))}
      </div>
      <button
        type="button"
        className="nav-mic"
        onClick={() => { feedback.mic(); onMic(); }}
        aria-label={t(lang, 'nav.mic')}
      >
        <span className="nav-mic__ring" aria-hidden="true" />
        <Mic size={29} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <div className="bottom-nav__side">
        {after.map((item) => (
          <NavItem key={item.key} item={item} active={active === item.key} lang={lang} />
        ))}
      </div>
    </nav>
  );
}
