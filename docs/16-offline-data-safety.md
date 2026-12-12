# 16 — Phase 11: Offline-first & data safety

Goal: a kirana owner can use the app for a full day without a network and reload it without losing a single entry.

## What this phase adds

### PWA install and offline load

- `public/manifest.webmanifest` declares the standalone app, theme colors, icon and start URL.
- `public/sw.js` is registered in production builds. It uses network-first for navigations (fresh deployment wins) with a cached shell as the offline fallback, and stale-while-revalidate/cache fallback for hashed static assets.
- `InstallPrompt` listens for `beforeinstallprompt` and shows a dismissible install card. It never shows once the app is already installed/standalone.
- Browser support: Chrome/Edge/Android can show the install prompt. Safari/iOS requires Share → Add to Home Screen; the app remains fully functional without a prompt.

### Backup and restore, tested in CI

JSON backups now have a readable envelope:

```json
{
  "_about": "Khatha-Sathi backup. Keep this file safe. Restore it from Settings → Backup & restore.",
  "format": "khatha-sathi-backup-v1",
  "exportedAt": "2026-12-13T00:00:00.000Z",
  "shopName": "Sharma Kirana",
  "data": { "version": 1, "shop": {}, "customers": [], "events": [] }
}
```

`tests/backup.test.js` restores the above envelope through a new `createLedger()` and verifies the events, customer balance, supplier balance and hash chain. It also restores a legacy raw snapshot and a passphrase-encrypted backup. Invalid files are rejected **before** the current on-device ledger is cleared. The restore path rebuilds and verifies the candidate ledger before clearing storage.

### Weekly “Backup ho gaya?” reminder

- Home shows the reminder when no JSON/encrypted JSON backup has completed for seven days.
- Settings shows when the last backup happened.
- “Remind me later” snoozes the reminder for seven days.
- Exporting JSON or encrypted JSON marks the backup complete. CSV export does not, because CSV is for accountants and cannot restore the ledger.

### Export for humans

Settings now supports:

- Plain JSON backup (readable envelope; complete ledger).
- Encrypted JSON backup (PBKDF2 + AES-GCM; passphrase never stored).
- CSV spreadsheet export with the columns `Seq,Date,Type,Customer,Amount,Note/Reason,Hash,Prev`.

### Storage-full and private-mode handling

IndexedDB is the primary on-device store. Every ledger persistence call now reports failures instead of silently dropping them:

- `QuotaExceededError` / IDB quota errors → plain “storage is full” banner with an action to open Backup.
- Private browsing or blocked IndexedDB/localStorage → plain “storage is blocked/private” banner with the same backup action.
- Other save failures → generic “could not save” banner. Receipts/settings that fail for account state also surface the same warning.

The ledger remains in memory for the open session, but the banner tells the owner not to close the app until a backup is downloaded.

### PIN on launch

Setting a 4-digit PIN enables the launch lock. Leaving PIN blank keeps the app optional-access. The Settings screen states this explicitly; hash-only storage and wrong-PIN rejection remain covered by existing tests.

## Manual airplane-mode acceptance run

Use a production preview (`npm run build && npm run preview`), not the dev server:

1. Load the app once while online.
2. Enable airplane mode.
3. Record at least three credit/payment entries, close the browser tab, reopen the preview URL.
4. Confirm every entry, customer, balances and ageing are still present.
5. Turn the network back on; reload and confirm again.
6. Export a JSON backup, clear site data, restore it, and confirm the hash-chain verification passes.

Do not claim this check has passed until it is performed on the release candidate artifact.

## Honest limits

- The service worker cannot make first-ever visit work offline; it must be loaded once online.
- Browser eviction policies can still delete site data under extreme storage pressure. Backup reminders reduce this risk; they do not eliminate it.
- Private mode differs by browser. The app detects and reports failures, but cannot force the browser to allow persistence.
- CSV is an export for review, not a restorable backup.
