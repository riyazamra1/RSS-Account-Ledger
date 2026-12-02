# RSS Account Ledger — Google Drive Automatic Sync Requirements

**Status:** Approved product requirements; implementation pending.
**Scope:** Google Drive synchronization for the RSS Account Ledger web app and supported desktop clients.
**Live web app:** https://rssapps.net/accounts/ledger/

## 1. Product objective

Google Drive must become the primary online copy of each user's ledger. The application must retain a local cache so the user can continue working offline. Users should not need to press a backup button after every change.

The existing web deployment is complete. These requirements cover the next Google Drive sync feature; they do not authorize changes to unrelated website paths or services.

## 2. Google account connection

- Let each user connect their own Google account using Google's supported OAuth flow.
- Request only the minimum Google Drive permissions needed to create and update the app's own ledger backup.
- Provide clear **Connect**, **Disconnect**, and **Reconnect** actions.
- Show which Google account is connected.
- Do not collect or store Google passwords.
- Keep OAuth access tokens out of the application server. Do not expose tokens, credentials, or private ledger contents in logs.
- Handle revoked permissions, expired tokens, account changes, and failed authorization with clear recovery guidance.

## 3. Automatic saving to Google Drive

- After a ledger change, automatically synchronize the updated data to the connected user's Google Drive.
- Debounce rapid edits so that each keystroke does not create a separate Drive request.
- Save without requiring the user to press the existing manual backup button.
- Show clear states such as **Syncing**, **Synced**, **Offline**, and **Sync failed**.
- Display the last successful synchronization time.
- Warn the user when local changes remain unsynchronized.
- Retry transient failures safely, with bounded backoff; never discard pending local changes after a failed upload.
- Preserve the existing manual backup/export capability.

## 4. Restore and multi-device use

- When the user connects the same Google account on another supported device, locate and offer to restore the latest valid ledger backup.
- Restore the user's company, daybook, sales, purchases, salary, loans, cheques, expenses, staff, history, budgets, staff loans, currency settings, and other supported ledger data.
- Do not silently replace local data with Drive data.
- Before first restore or migration, explain whether local data or Drive data will be retained.
- Verify the downloaded file, schema/version, integrity, and successful local import before reporting restore completion.
- Keep data belonging to different Google accounts separate.

## 5. Offline-first behavior

- Continue allowing ledger entry and editing without an internet connection.
- Keep a local cache as the working copy while offline.
- Track pending local changes and queue them for synchronization when connectivity returns.
- Resume synchronization automatically when the app is online again.
- Never mark unsynchronized changes as successfully saved to Drive.
- Ensure app restart does not discard the pending-sync state.

## 6. Data security and privacy

- Encrypt ledger contents before uploading them to Google Drive; do not upload readable ledger records.
- Use authenticated encryption and verify integrity before accepting downloaded data.
- Keep each user's backup isolated in that user's own Drive.
- Do not transmit private ledger contents to RSS servers for synchronization.
- Do not place OAuth tokens, encryption secrets, or private ledger data in public assets, source maps, logs, analytics, or error reports.
- Define a secure cross-device encryption-key recovery method before implementation. Google sign-in alone must not be treated as an encryption key. The chosen approach must allow the user to decrypt their backup on another device without sending the secret to RSS servers.
- Explain recovery-key/passphrase responsibilities clearly to the user.

## 7. Conflict handling and recovery

- Detect when the Drive copy and local copy have both changed since the last successful sync.
- Use revision metadata and conditional updates where supported to prevent lost updates.
- Never silently overwrite a newer copy.
- If changes conflict, preserve both versions and ask the user how to resolve them.
- Keep recoverable prior versions or snapshots before replacing a Drive backup.
- Validate backup format and integrity before restore.
- Provide actionable errors and a way to retry synchronization.

## 8. Existing-data migration

- Preserve all existing local ledger records.
- On the first Google Drive connection, offer to upload the current local ledger as the initial Drive copy.
- Verify the uploaded backup by reading it back and validating its contents before treating Drive as the primary online copy.
- If a Drive backup already exists, compare timestamps/revisions and ask before choosing which copy to keep.
- Do not delete local data after migration.

## 9. Supported platforms

### Web application — required

- Integrate synchronization into the existing web app at https://rssapps.net/accounts/ledger/.
- Use the user's browser session and Google OAuth flow.
- Keep browser local storage as the offline cache.
- Ensure refresh, tab close/reopen, and temporary network loss do not silently lose pending changes.

### Windows desktop — required

- Support the Windows executable application.
- Use an OAuth flow appropriate for a desktop/installed application; do not assume the web app's authorized-origin configuration is sufficient.
- Keep a local offline cache and pending-sync queue.
- Preserve ledger data across application updates and normal reinstalls.

### Android — conditional

- Support Android only if the existing application architecture and Google OAuth integration can securely support it.
- Do not claim Android support until the Android build has been tested for connect, sync, offline queue, restore, and conflict handling.

## 10. Scope and deployment safeguards

- Keep all web changes within the Ledger application at /accounts/ledger/.
- Do not modify the /accounts/ landing page, the RSS homepage, other account routes, or unrelated website paths.
- Do not replace or alter the existing catch-all website Worker/route.
- Keep desktop packaging and web deployment workflows separate.
- Do not publish private workbook files, screenshots, user records, credentials, or test data.
- Do not introduce paid services, new domains, external accounts, or additional infrastructure without explicit approval.

## 11. Acceptance criteria

The feature is not complete until all applicable checks pass:

1. A user can connect and disconnect their own Google account.
2. A ledger edit is automatically uploaded after the configured debounce interval.
3. The UI accurately reports sync status and last successful sync time.
4. Offline edits survive app restart and synchronize after connectivity returns.
5. A second supported device can restore and decrypt the same user's ledger.
6. Existing local records are preserved during first-time migration.
7. Simultaneous edits on two devices cannot silently overwrite one another.
8. Failed uploads and invalid backups are reported without data loss.
9. Uploaded ledger contents are encrypted and integrity-checked.
10. Web deployment changes remain isolated to /accounts/ledger/.
11. Windows executable behavior is tested independently from the web deployment.
12. Android is reported as supported only after its end-to-end tests pass.

## 12. Decisions required before implementation

The encryption recovery mechanism must be selected before coding the cross-device encryption flow. The implementation plan must also confirm the exact OAuth client configuration and supported desktop redirect strategy. Do not weaken encryption or conflict protection to avoid these decisions.

---

**Core rule:** Google Drive is the primary online copy; local storage is the offline working cache. Local changes must never be silently lost or overwritten.
