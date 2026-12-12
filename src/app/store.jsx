import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createLedger, createLocalLedger, DEFAULT_SHOP, STORAGE_KEY } from '../ledger/api.js';
import { buildSeed } from '../ledger/seed.js';
import { loadSettings, saveSettings, resetSettings, isPinSet, verifyPin, DEFAULT_SETTINGS } from './lib/settings.js';
import { mergeCustomerRows } from './lib/format.js';

const AppContext = createContext(null);

const demoFromUrl = () => {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('demo') === '1';
};

function emptySeed(shopName) {
  return {
    version: 1,
    shop: { ...DEFAULT_SHOP, name: shopName || DEFAULT_SHOP.name, createdAt: Date.now() },
    customers: [],
    suppliers: [],
    events: [],
    supplierEvents: []
  };
}

function buildLedger(settings, demo) {
  if (demo) {
    const seed = buildSeed();
    const ledger = createLedger({
      shop: { ...seed.shop, name: 'Khatha-Sathi Demo Store' },
      customers: seed.customers,
      suppliers: seed.suppliers,
      events: seed.events,
      supplierEvents: seed.supplierEvents
    });
    return ledger;
  }
  return createLocalLedger({ seed: () => emptySeed(settings.shopName) });
}

export function AppProvider({ children }) {
  const demo = useMemo(demoFromUrl, []);
  const [settings, setSettings] = useState(() =>
    demo
      ? { ...DEFAULT_SETTINGS, onboarded: true, tutorialDone: true, language: 'hi', shopName: 'Khatha-Sathi Demo Store' }
      : loadSettings()
  );

  const ledgerRef = useRef(null);
  if (!ledgerRef.current) {
    ledgerRef.current = buildLedger(settings, demo);
    if (!demo && settings.shopName && ledgerRef.current.shop.name !== settings.shopName) {
      try { ledgerRef.current.updateShop({ name: settings.shopName, language: settings.language }); } catch { /* keep default */ }
    }
  }
  const ledger = ledgerRef.current;

  const [version, setVersion] = useState(0);
  const [locked, setLocked] = useState(() => !demo && isPinSet(settings));
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    const unsubscribe = ledger.subscribe((payload) => {
      if (payload?.kind !== 'noop') setVersion((v) => v + 1);
    });
    return unsubscribe;
  }, [ledger]);

  useEffect(() => {
    if (!demo) saveSettings(settings);
    document.documentElement.lang = settings.language;
    if (settings.largeText) document.documentElement.setAttribute('data-large', '');
    else document.documentElement.removeAttribute('data-large');
  }, [settings, demo]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const notify = useCallback((message, tone = 'ok') => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, tone });
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setLanguage = useCallback((language) => {
    setSettings((prev) => ({ ...prev, language }));
    try { ledger.updateShop({ language }); } catch { /* metadata only */ }
  }, [ledger]);

  const completeOnboarding = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch, onboarded: true, tutorialDone: true }));
    if (patch?.shopName) {
      try { ledger.updateShop({ name: patch.shopName, language: patch.language }); } catch { /* keep default */ }
    }
    setLocked(false);
  }, [ledger]);

  /* ---- derived data, recomputed from the event log on every change ---- */
  const balances = useMemo(() => ledger.getBalances(), [ledger, version]);
  const allProfiles = useMemo(() => ledger.getCustomers(), [ledger, version]);
  const customers = useMemo(
    () => mergeCustomerRows(allProfiles.filter((c) => !c.mergedInto), balances),
    [allProfiles, balances]
  );
  const totals = useMemo(() => ledger.getTotals(), [ledger, version]);
  const ageing = useMemo(() => ledger.getAgeing(), [ledger, version]);
  const events = useMemo(() => ledger.getEvents(), [ledger, version]);
  const profileById = useMemo(() => new Map(allProfiles.map((c) => [c.id, c])), [allProfiles]);

  /* ---- writes ---- */
  const append = useCallback((type, data, opts) => {
    const event = ledger.append(type, data, opts);
    return event;
  }, [ledger]);

  const undo = useCallback((eventId, reason = 'Undo from the app') => {
    const event = ledger.append('undo', { targetId: eventId, reason });
    return event;
  }, [ledger]);

  const addCustomer = useCallback((payload) => ledger.addCustomer(payload), [ledger]);
  const updateCustomer = useCallback((id, patch) => ledger.updateCustomer(id, patch), [ledger]);
  const mergeCustomers = useCallback((payload) => ledger.mergeCustomers(payload), [ledger]);

  const verify = useCallback(() => ledger.verify(), [ledger]);

  const exportJSON = useCallback(() => ledger.exportJSON(), [ledger]);
  const toCSV = useCallback(() => ledger.toCSV(), [ledger]);

  const unlock = useCallback((pin) => {
    if (verifyPin(pin, settings)) {
      setLocked(false);
      return true;
    }
    return false;
  }, [settings]);

  const lockNow = useCallback(() => { if (isPinSet(settings)) setLocked(true); }, [settings]);

  const resetAll = useCallback(() => {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    resetSettings();
    window.location.hash = '';
    window.location.reload();
  }, []);

  const value = {
    demo,
    ledger,
    settings,
    version,
    locked,
    toast,
    notify,
    balances,
    customers,
    totals,
    ageing,
    events,
    profileById,
    updateSettings,
    setLanguage,
    completeOnboarding,
    append,
    undo,
    addCustomer,
    updateCustomer,
    mergeCustomers,
    verify,
    exportJSON,
    toCSV,
    unlock,
    lockNow,
    resetAll
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export default AppContext;
