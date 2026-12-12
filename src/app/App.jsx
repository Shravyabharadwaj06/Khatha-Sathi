import React, { useEffect, useRef, useState } from 'react';
import { useApp } from './store.jsx';
import { useRoute, navigate } from './lib/router.js';
import { t } from './lib/i18n.js';
import { buildDraft, findCustomerByName } from './lib/draft.js';
import { feedback } from './lib/feedback.js';
import {
  createRecognizer, speechRecognitionSupport, stopSpeaking
} from './lib/speech.js';
import { parseEntry } from '../nlu/parse.js';
import Onboarding from './screens/Onboarding.jsx';
import Home from './screens/Home.jsx';
import Customers from './screens/Customers.jsx';
import Ask from './screens/Ask.jsx';
import Reports from './screens/Reports.jsx';
import LockScreen from './screens/LockScreen.jsx';
import VoiceOverlay from './components/VoiceOverlay.jsx';
import ConfirmSheet from './components/ConfirmSheet.jsx';
import BalanceSheet from './components/BalanceSheet.jsx';
import BottomNav from './components/BottomNav.jsx';
import Toast from './components/Toast.jsx';

const IDLE = { mode: 'idle' };

export default function App() {
  const app = useApp();
  const { settings, customers, locked, append, addCustomer, notify, toast } = app;
  const route = useRoute();
  const lang = settings.language;

  const [flow, setFlow] = useState(IDLE);
  const recRef = useRef(null);
  const sessionRef = useRef(0);

  const stopRecognizer = () => {
    try { recRef.current?.abort(); } catch { /* ignore */ }
    recRef.current = null;
  };

  useEffect(() => () => { stopRecognizer(); stopSpeaking(); }, []);

  const closeFlow = () => {
    sessionRef.current += 1;
    stopRecognizer();
    stopSpeaking();
    setFlow(IDLE);
  };

  const handleVoiceText = async (text, language = lang) => {
    const value = String(text ?? '').trim();
    const session = ++sessionRef.current;
    if (!value) {
      setFlow({ mode: 'voice', state: 'error', transcript: '', error: t(language, 'voice.heardNothing') });
      feedback.error();
      return;
    }

    stopRecognizer();
    setFlow({ mode: 'voice', state: 'thinking', transcript: value, error: '' });

    try {
      const parsed = await parseEntry(value, {
        customers: app.customers.map((c) => ({ id: c.id, name: c.name, aliases: c.aliases })),
        now: Date.now()
      });
      if (session !== sessionRef.current) return;

      if (parsed.intent === 'balance') {
        const customer = parsed.customer?.id
          ? app.customers.find((c) => c.id === parsed.customer.id)
          : findCustomerByName(parsed.customer?.name || '', app.customers);
        setFlow({
          mode: 'balance',
          customerId: customer?.id || null,
          name: customer?.name || parsed.customer?.name || ''
        });
        feedback.success();
        return;
      }

      const draft = buildDraft(parsed, value);
      if (draft.unsupported) {
        setFlow({
          mode: 'voice',
          state: 'error',
          transcript: value,
          error: t(language, 'voice.unsupportedIntent')
        });
        feedback.error();
        return;
      }

      setFlow({ mode: 'confirm', draft });
      feedback.tap();
    } catch {
      if (session !== sessionRef.current) return;
      setFlow({ mode: 'voice', state: 'error', transcript: value, error: t(language, 'voice.error') });
      feedback.error();
    }
  };

  const startVoice = (languageOverride) => {
    const language = languageOverride || lang;
    sessionRef.current += 1;
    stopRecognizer();
    stopSpeaking();
    feedback.mic();

    if (!speechRecognitionSupport()) {
      setFlow({ mode: 'voice', state: 'error', transcript: '', error: t(language, 'voice.unsupported') });
      return;
    }

    setFlow({ mode: 'voice', state: 'listening', transcript: '', error: '' });
    let errored = false;
    const recognizer = createRecognizer({
      lang: language,
      onInterim: (text) => setFlow((current) => (
        current.mode === 'voice' && current.state === 'listening'
          ? { ...current, transcript: text }
          : current
      )),
      onError: (code) => {
        errored = true;
        const denied = code === 'not-allowed' || code === 'service-not-allowed';
        setFlow({
          mode: 'voice',
          state: 'error',
          transcript: '',
          error: t(language, denied ? 'voice.permissionDenied' : 'voice.error')
        });
        feedback.error();
      },
      onEnd: (finalText) => {
        if (errored) return;
        if (finalText) handleVoiceText(finalText, language);
        else {
          setFlow({ mode: 'voice', state: 'error', transcript: '', error: t(language, 'voice.heardNothing') });
          feedback.error();
        }
      }
    });
    if (!recognizer) {
      setFlow({ mode: 'voice', state: 'error', transcript: '', error: t(language, 'voice.unsupported') });
      return;
    }
    recRef.current = recognizer;
    recognizer.start();
  };

  const openManual = (customer = null, type = 'credit') => {
    feedback.tap();
    setFlow({
      mode: 'confirm',
      draft: {
        type,
        hasIntent: true,
        unsupported: false,
        customer: customer ? { id: customer.id, name: customer.name, isNew: false } : null,
        isNewCustomer: false,
        amount: null,
        amountOptions: [],
        needs: ['amount', ...(customer ? [] : ['customer'])],
        confidence: 1,
        transcript: ''
      }
    });
  };

  const handleConfirm = (payload) => {
    try {
      let customerId = payload.customerId;
      if (!customerId && payload.newCustomerName) {
        const result = addCustomer({ name: payload.newCustomerName });
        customerId = result.customer.id;
      }
      if (!customerId) throw new Error('NO_CUSTOMER');

      const data = {
        customerId,
        amount: payload.amount,
        source: 'voice'
      };
      if (payload.type === 'writeoff') data.reason = payload.note || 'Spoken write-off';
      else if (payload.note) data.note = payload.note;
      if (payload.transcript) data.transcript = payload.transcript;

      append(payload.type, data);
      feedback.success();
      notify(t(lang, 'toast.recorded'), 'ok');
      closeFlow();
      navigate('/');
    } catch {
      feedback.error();
      notify(t(lang, 'confirm.invalidCustomer'), 'error');
    }
  };

  const finishOnboarding = (patch) => {
    navigate('/');
    window.setTimeout(() => startVoice(patch?.language), 420);
  };

  const balanceFlow = flow.mode === 'balance'
    ? (() => {
        const customer = flow.customerId
          ? app.customers.find((c) => c.id === flow.customerId)
          : findCustomerByName(flow.name, app.customers);
        return { customer, row: customer ? { balance: customer.balance, ageDays: customer.ageDays } : null };
      })()
    : null;

  if (!settings.onboarded) {
    return (
      <>
        <Onboarding onFinish={finishOnboarding} />
        <Toast toast={toast} />
      </>
    );
  }

  if (locked) {
    return (
      <>
        <LockScreen lang={lang} />
        <Toast toast={toast} />
      </>
    );
  }

  return (
    <div className="app">
      <main className="app__main">
        {route.name === 'home' ? (
          <Home lang={lang} onVoice={() => startVoice()} onManual={() => openManual()} />
        ) : null}
        {route.name === 'customers' ? (
          <Customers
            param={route.param}
            lang={lang}
            onVoice={() => startVoice()}
            onManual={openManual}
          />
        ) : null}
        {route.name === 'ask' ? <Ask lang={lang} /> : null}
        {route.name === 'reports' ? <Reports lang={lang} /> : null}
      </main>

      <BottomNav active={route.name} lang={lang} onMic={() => startVoice()} />

      {flow.mode === 'voice' ? (
        <VoiceOverlay
          lang={lang}
          state={flow.state}
          transcript={flow.transcript}
          error={flow.error}
          onCancel={closeFlow}
          onRetry={() => startVoice()}
          onTypedSubmit={(text) => handleVoiceText(text)}
        />
      ) : null}

      {flow.mode === 'confirm' ? (
        <ConfirmSheet
          draft={flow.draft}
          lang={lang}
          customers={app.customers}
          onClose={closeFlow}
          onConfirm={handleConfirm}
        />
      ) : null}

      {flow.mode === 'balance' ? (
        <BalanceSheet
          lang={lang}
          customer={balanceFlow?.customer}
          row={balanceFlow?.row}
          onClose={closeFlow}
          onVoice={() => startVoice()}
          onOpenCustomer={(customer) => {
            closeFlow();
            navigate(`/customers/${encodeURIComponent(customer.id)}`);
          }}
        />
      ) : null}

      <Toast toast={toast} />
    </div>
  );
}
