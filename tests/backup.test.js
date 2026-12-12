// Phase 11 — backup/restore round trip, weekly reminder, and storage error mapping.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createLedger } from '../src/ledger/api.js';
import { createBackup, unwrapBackup, isBackupDue, BACKUP_INTERVAL_MS } from '../src/app/lib/backup.js';
import { encryptJson, decryptJson } from '../src/app/lib/crypto.js';
import { storageErrorKey } from '../src/app/lib/storage.js';
import { shouldLockOnLaunch, isPinSet } from '../src/app/lib/settings.js';

const T0 = Date.UTC(2026, 11, 12, 5, 0, 0);

function sourceLedger() {
  const ledger = createLedger({
    now: () => T0,
    shop: { id: 'shop_test', name: 'Round Trip Store', language: 'hi', currency: 'INR', createdAt: T0 },
    suppliers: [{ id: 'sup_1', name: 'Stock Brothers', aliases: [] }]
  });
  const { customer } = ledger.addCustomer({ name: 'Ramesh' });
  ledger.append('credit', { customerId: customer.id, amount: 340, source: 'voice' });
  ledger.append('payment', { customerId: customer.id, amount: 120, source: 'voice' });
  ledger.appendSupplier('purchase', { supplierId: 'sup_1', amount: 1200 });
  return ledger;
}

test('backup: human-readable JSON round trip preserves the full ledger', async () => {
  const before = sourceLedger();
  const snapshot = before.exportJSON();
  const backup = createBackup(snapshot, { now: T0 });

  assert.equal(backup.format, 'khatha-sathi-backup-v1');
  assert.equal(backup.shopName, 'Round Trip Store');
  assert.match(backup._about, /Khatha-Sathi backup/);
  assert.equal(Number.isNaN(Date.parse(backup.exportedAt)), false);

  const parsed = JSON.parse(JSON.stringify(backup));
  const restored = createLedger(unwrapBackup(parsed));
  assert.equal(restored.verify().ok, true);
  assert.equal(restored.getBalances()[0].balance, 220);
  assert.equal(restored.getSuppliers()[0].payable, 1200);
  assert.equal(restored.getEvents().length, before.getEvents().length);
  assert.equal(restored.exportJSON().shop.name, 'Round Trip Store');
});

test('backup: legacy raw ledger snapshots still restore', () => {
  const snapshot = sourceLedger().exportJSON();
  assert.equal(unwrapBackup(JSON.stringify(snapshot)).events.length, snapshot.events.length);
});

test('backup: encrypted backup decrypts through the same restore path', async () => {
  const snapshot = sourceLedger().exportJSON();
  const encrypted = await encryptJson(createBackup(snapshot, { now: T0 }), 'correct horse battery staple');
  const decrypted = await decryptJson(encrypted, 'correct horse battery staple');
  const restored = createLedger(unwrapBackup(decrypted));
  assert.equal(restored.verify().ok, true);
  assert.equal(restored.getBalances()[0].balance, 220);
  await assert.rejects(decryptJson(encrypted, 'wrong passphrase'));
});

test('backup: invalid or unsupported backup is rejected before restore', () => {
  assert.throws(() => unwrapBackup('{"hello":"world"}'), /BAD_BACKUP/);
  assert.throws(() => unwrapBackup({ format: 'somebody-else', data: { events: [] } }), /BAD_BACKUP/);
});

test('CSV backup has a readable header and one row per event', () => {
  const csv = sourceLedger().toCSV();
  const [header, ...rows] = csv.trim().split('\n');
  assert.equal(header, 'Seq,Date,Type,Customer,Amount,Note/Reason,Hash,Prev');
  assert.equal(rows.length, 2);
  assert.match(csv, /"Ramesh"/);
});

test('CSV escapes spreadsheet formula cells', () => {
  const ledger = createLedger({ now: () => T0 });
  const { customer } = ledger.addCustomer({ name: '=HYPERLINK(\"https://bad.example\",\"open\")' });
  ledger.append('credit', { customerId: customer.id, amount: 10 });
  assert.match(ledger.toCSV(), /"'=HYPERLINK/);
});

test('backup reminder: only nudges after seven days', () => {
  const now = T0;
  assert.equal(isBackupDue({ lastBackupAt: now - BACKUP_INTERVAL_MS }, now), true);
  assert.equal(isBackupDue({ lastBackupAt: now - BACKUP_INTERVAL_MS + 1 }, now), false);
  assert.equal(isBackupDue({ backupReminderDismissedAt: now - 1000 }, now), false);
  assert.equal(isBackupDue({}, now), true);
});

test('storage failures map to plain user-facing messages', () => {
  assert.equal(storageErrorKey({ name: 'QuotaExceededError' }), 'storage.full');
  assert.equal(storageErrorKey({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), 'storage.full');
  assert.equal(storageErrorKey({ name: 'SecurityError' }), 'storage.private');
  assert.equal(storageErrorKey(new Error('NO_IDB')), 'storage.private');
  assert.equal(storageErrorKey(new Error('disk vanished')), 'storage.saveFailed');
});

test('PIN is optional at launch; setting one enables the launch lock', () => {
  assert.equal(isPinSet({ pinHash: null }), false);
  assert.equal(shouldLockOnLaunch({ pinHash: null }), false);
  assert.equal(shouldLockOnLaunch({ pinHash: 'a'.repeat(64) }), true);
  assert.equal(shouldLockOnLaunch({ pinHash: 'a'.repeat(64) }, { demo: true }), false);
});
