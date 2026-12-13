// Backup envelopes and the weekly reminder rule. Pure and storage-free so the
// full export → download → restore round trip can run in CI.

export const BACKUP_FORMAT = 'khatha-sathi-backup-v1';
export const BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

/** Add a readable header without changing the ledger snapshot itself. */
export function createBackup(snapshot, { now = Date.now() } = {}) {
  if (!snapshot || !Array.isArray(snapshot.events)) throw new Error('BAD_LEDGER');
  return {
    _about: 'Khatha-Sathi backup. Keep this file safe. Restore it from Settings → Backup & restore.',
    format: BACKUP_FORMAT,
    exportedAt: new Date(now).toISOString(),
    shopName: snapshot.shop?.name || '',
    data: snapshot
  };
}

/** Accept this app's backup envelope and legacy raw ledger snapshots. */
export function unwrapBackup(input) {
  const payload = typeof input === 'string' ? JSON.parse(input) : input;
  const snapshot = payload?.format === BACKUP_FORMAT ? payload.data : payload;
  if (!snapshot || !Array.isArray(snapshot.events) || !Array.isArray(snapshot.customers)) {
    throw new Error('BAD_BACKUP');
  }
  return snapshot;
}

/** True after seven days without a completed JSON backup or a reminder dismissal. */
export function isBackupDue(
  { lastBackupAt = 0, backupReminderDismissedAt = 0 } = {},
  now = Date.now()
) {
  const valid = (value) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
  const baseline = Math.max(valid(lastBackupAt), valid(backupReminderDismissedAt));
  return Number(now) - baseline >= BACKUP_INTERVAL_MS;
}
