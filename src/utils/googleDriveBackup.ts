import { ExcelWorkbookData, buildExcelWorkbook } from './excelExporter';
import { LedgerBackupPayload } from './backupRestore';
import * as XLSX from 'xlsx';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const AUTO_SYNC_CONFIG_PREFIX = 'rss_account_ledger_gdrive_sync_config_v3';
const DEFAULT_OAUTH_CLIENT_ID =
  firebaseConfig.oAuthClientId ||
  '580261790123-716kdea273rk9ind2nir78haha4tcg2o.apps.googleusercontent.com';

const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

// Pre-initialize Firebase App, Auth, and GoogleAuthProvider at module load
// so signInWithPopup executes synchronously inside user click handlers (prevents popup blockers).
const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const firebaseAuth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory OAuth access token cache (NEVER persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedConnectedEmail: string | null = null;
let activeDriveTenantId: string | null = null;
let isSigningIn = false;
let autoSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export interface GoogleDriveSyncConfig {
  enabled: boolean;
  frequency: '5min' | '10min' | '30min' | '1h' | 'daily' | '12h' | 'manual' | 'every_change';
  lastSyncedAt: string | null;
  lastSyncStatus: 'success' | 'failed' | 'never';
  lastFileId?: string;
  lastJsonFileId?: string;
  folderId?: string;
  autoSyncJsonFileId?: string;
  autoSyncXlsxFileId?: string;
  clientId?: string;
  connectedEmail?: string;
}

export interface GoogleDriveBackupFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  webViewLink?: string;
  tenantId?: string;
  companyName?: string;
  backupKind?: 'full-json' | 'excel';
}

function getSyncConfigStorageKey(tenantId?: string | null): string {
  const tid = tenantId || activeDriveTenantId;
  return tid ? `${AUTO_SYNC_CONFIG_PREFIX}_${tid}` : AUTO_SYNC_CONFIG_PREFIX;
}

export function setActiveDriveTenant(tenantId: string | null): void {
  if (activeDriveTenantId !== tenantId) {
    activeDriveTenantId = tenantId;
    // Clear in-memory Google Drive session when switching/signing out of a customer workspace
    cachedAccessToken = null;
    cachedConnectedEmail = null;
    if (autoSyncDebounceTimer) {
      clearTimeout(autoSyncDebounceTimer);
      autoSyncDebounceTimer = null;
    }
  }
}

export function getGoogleDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function isGoogleDriveConnected(): boolean {
  return Boolean(cachedAccessToken);
}

export function getGoogleDriveConnectedEmail(): string | null {
  return cachedConnectedEmail || null;
}

export function initGoogleDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(firebaseAuth, (user: User | null) => {
    if (user && cachedAccessToken) {
      cachedConnectedEmail = user.email || cachedConnectedEmail;
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!user && !cachedAccessToken && !isSigningIn) {
      cachedConnectedEmail = null;
      onAuthFailure?.();
    }
  });
}

export function getDriveSyncConfig(tenantId?: string | null): GoogleDriveSyncConfig {
  try {
    const saved = localStorage.getItem(getSyncConfigStorageKey(tenantId));
    if (saved) {
      const parsed = JSON.parse(saved) as GoogleDriveSyncConfig & { accessToken?: string };
      const { accessToken: _legacyToken, ...cleanConfig } = parsed;
      if (
        !cleanConfig.clientId ||
        cleanConfig.clientId === '876600270674-apps.googleusercontent.com'
      ) {
        cleanConfig.clientId = DEFAULT_OAUTH_CLIENT_ID;
      }
      return {
        enabled: Boolean(cleanConfig.enabled),
        frequency: cleanConfig.frequency || 'every_change',
        lastSyncedAt: cleanConfig.lastSyncedAt || null,
        lastSyncStatus: cleanConfig.lastSyncStatus || 'never',
        lastFileId: cleanConfig.lastFileId,
        lastJsonFileId: cleanConfig.lastJsonFileId,
        folderId: cleanConfig.folderId,
        autoSyncJsonFileId: cleanConfig.autoSyncJsonFileId,
        autoSyncXlsxFileId: cleanConfig.autoSyncXlsxFileId,
        clientId: cleanConfig.clientId,
        connectedEmail: cachedConnectedEmail || cleanConfig.connectedEmail,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    enabled: false,
    frequency: 'every_change',
    lastSyncedAt: null,
    lastSyncStatus: 'never',
    clientId: DEFAULT_OAUTH_CLIENT_ID,
  };
}

export function saveDriveSyncConfig(
  config: GoogleDriveSyncConfig,
  tenantId?: string | null
) {
  try {
    const sanitized: GoogleDriveSyncConfig = {
      enabled: Boolean(config.enabled),
      frequency: config.frequency || 'every_change',
      lastSyncedAt: config.lastSyncedAt || null,
      lastSyncStatus: config.lastSyncStatus || 'never',
      lastFileId: config.lastFileId,
      lastJsonFileId: config.lastJsonFileId,
      folderId: config.folderId,
      autoSyncJsonFileId: config.autoSyncJsonFileId,
      autoSyncXlsxFileId: config.autoSyncXlsxFileId,
      connectedEmail: config.connectedEmail,
      clientId:
        !config.clientId || config.clientId === '876600270674-apps.googleusercontent.com'
          ? DEFAULT_OAUTH_CLIENT_ID
          : config.clientId,
    };
    localStorage.setItem(getSyncConfigStorageKey(tenantId), JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
}

async function fetchDriveAccountEmail(token: string): Promise<string | null> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { emailAddress?: string } };
    return data.user?.emailAddress || null;
  } catch {
    return null;
  }
}

export interface GoogleDriveSignInResult {
  accessToken: string;
  email?: string;
}

export interface GoogleDriveAuthError extends Error {
  code?: string;
  canTryDirectGIS?: boolean;
}

/**
 * Primary Google Drive sign-in via Firebase Auth GoogleAuthProvider.
 * MUST be called directly inside a user click event handler without any preceding await.
 */
export async function signInWithGoogleDrive(
  tenantId?: string | null
): Promise<GoogleDriveSignInResult> {
  if (tenantId) activeDriveTenantId = tenantId;
  isSigningIn = true;
  try {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      const err: GoogleDriveAuthError = new Error(
        'Google Sign-In completed, but no Google Drive access token was granted. Please allow Google Drive access and try again.'
      );
      err.canTryDirectGIS = true;
      throw err;
    }

    cachedAccessToken = credential.accessToken;
    cachedConnectedEmail =
      result.user?.email || (await fetchDriveAccountEmail(credential.accessToken));

    const currentConfig = getDriveSyncConfig(tenantId);
    saveDriveSyncConfig(
      {
        ...currentConfig,
        enabled: true,
        connectedEmail: cachedConnectedEmail || currentConfig.connectedEmail,
      },
      tenantId
    );

    return {
      accessToken: cachedAccessToken,
      email: cachedConnectedEmail || undefined,
    };
  } catch (error: any) {
    const code = error?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      const err: GoogleDriveAuthError = new Error(
        'Google Sign-In popup was closed before completing. Click Sign in with Google to try again.'
      );
      err.code = code;
      throw err;
    }
    if (code === 'auth/popup-blocked') {
      const err: GoogleDriveAuthError = new Error(
        'Browser blocked the Google Sign-In popup window. Please allow popups for this site and click Sign in with Google again.'
      );
      err.code = code;
      err.canTryDirectGIS = true;
      throw err;
    }
    if (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-allowed') {
      const err: GoogleDriveAuthError = new Error(
        `Firebase popup auth is not enabled for this domain (${window.location.hostname}). Click "Connect via Direct Google OAuth" below to sign in directly.`
      );
      err.code = code;
      err.canTryDirectGIS = true;
      throw err;
    }
    const err: GoogleDriveAuthError = new Error(
      error?.message || 'Google Sign-In failed. Please allow popups and try again.'
    );
    err.code = code;
    err.canTryDirectGIS = true;
    throw err;
  } finally {
    isSigningIn = false;
  }
}

declare const window: any;

/**
 * Secondary direct Google Identity Services (GIS) OAuth popup.
 * MUST ONLY be called directly from a fresh user click handler (never after an await)
 * so the browser preserves user-gesture activation and does not block the popup.
 */
export function signInWithGoogleDriveGIS(
  onSuccess: (token: string, email?: string) => void,
  onError: (errorMsg: string) => void,
  tenantId?: string | null
): void {
  if (tenantId) activeDriveTenantId = tenantId;
  if (
    typeof window === 'undefined' ||
    !window.google?.accounts?.oauth2?.initTokenClient
  ) {
    onError(
      'Google Identity Services script is not loaded (you may be offline). Local backup files remain available.'
    );
    return;
  }

  try {
    const config = getDriveSyncConfig(tenantId);
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: DEFAULT_OAUTH_CLIENT_ID,
      scope: GOOGLE_DRIVE_SCOPES.join(' '),
      callback: async (response: any) => {
        if (response?.error) {
          onError(response.error_description || response.error || 'Google authorization failed.');
          return;
        }
        if (response?.access_token) {
          cachedAccessToken = response.access_token;
          const driveEmail = await fetchDriveAccountEmail(response.access_token);
          if (driveEmail) {
            cachedConnectedEmail = driveEmail;
          }
          const updated = getDriveSyncConfig(tenantId);
          saveDriveSyncConfig(
            {
              ...updated,
              enabled: true,
              connectedEmail: cachedConnectedEmail || updated.connectedEmail,
            },
            tenantId
          );
          onSuccess(response.access_token, cachedConnectedEmail || undefined);
        } else {
          onError('Could not obtain a Google Drive access token.');
        }
      },
      error_callback: (err: any) => {
        if (err?.type === 'popup_closed') {
          onError('Google Sign-In popup was closed before completing.');
        } else if (err?.type === 'popup_failed_to_open') {
          onError(
            'Browser blocked the popup window. Please allow popups for this site and try again.'
          );
        } else {
          onError(err?.message || 'Google Sign-In popup was blocked or cancelled.');
        }
      },
    });

    client.requestAccessToken({ prompt: 'consent' });
  } catch (err: any) {
    onError(err?.message || 'Unable to launch Google OAuth popup.');
  }
}

export async function signOutGoogleDrive(tenantId?: string | null): Promise<void> {
  cachedAccessToken = null;
  cachedConnectedEmail = null;
  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }
  try {
    await firebaseAuth.signOut();
  } catch {
    // ignore sign-out errors if user was only signed in via GIS
  }
  const config = getDriveSyncConfig(tenantId);
  saveDriveSyncConfig(
    {
      ...config,
      connectedEmail: undefined,
    },
    tenantId
  );
}

async function verifyOrCreateBackupFolder(
  token: string,
  companyName: string,
  tenantId?: string | null,
  existingFolderId?: string
): Promise<string | undefined> {
  try {
    if (existingFolderId) {
      const checkRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          existingFolderId
        )}?fields=id,trashed`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (checkRes.ok) {
        const meta = (await checkRes.json()) as { id?: string; trashed?: boolean };
        if (meta.id && !meta.trashed) return meta.id;
      }
    }

    const safeLabel = (companyName || 'Workspace').trim().slice(0, 60);
    const folderName = `RSS Account Ledger Backups - ${safeLabel}`;
    const searchQ = `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const listRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        searchQ
      )}&fields=files(id,name)&pageSize=5`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (listRes.ok) {
      const listData = (await listRes.json()) as { files?: { id: string }[] };
      if (listData.files && listData.files.length > 0) {
        return listData.files[0].id;
      }
    }

    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        appProperties: {
          rssApp: 'rss-account-ledger',
          ...(tenantId ? { tenantId } : {}),
        },
      }),
    });
    if (createRes.ok) {
      const created = (await createRes.json()) as { id?: string };
      return created.id;
    }
  } catch {
    // Fallback cleanly to Drive root if folder creation is skipped
  }
  return undefined;
}

async function uploadOrUpdateDriveFile(params: {
  token: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  folderId?: string;
  updateFileId?: string;
  appProperties: Record<string, string>;
}): Promise<{ status: number; ok: boolean; fileId?: string; errorText?: string }> {
  const { token, fileName, mimeType, blob, folderId, updateFileId, appProperties } = params;

  const attemptUpload = async (targetFileId?: string) => {
    const metadata: Record<string, unknown> = {
      name: fileName,
      mimeType,
      appProperties,
      ...(!targetFileId && folderId ? { parents: [folderId] } : {}),
    };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', blob);

    const url = targetFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
          targetFileId
        )}?uploadType=multipart&fields=id,name`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name';

    const res = await fetch(url, {
      method: targetFileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
    });

    if (!res.ok) {
      return { status: res.status, ok: false, errorText: await res.text() };
    }
    const json = (await res.json()) as { id?: string };
    return { status: res.status, ok: true, fileId: json.id };
  };

  const first = await attemptUpload(updateFileId);
  if (!first.ok && updateFileId && first.status === 404) {
    // File was deleted in Drive — create a fresh file cleanly
    return attemptUpload(undefined);
  }
  return first;
}

export async function backupToGoogleDrive(
  workbookData: ExcelWorkbookData,
  options?: {
    accessToken?: string;
    tenantId?: string | null;
    backupPayload?: LedgerBackupPayload;
    mode?: 'manual' | 'auto';
  }
): Promise<{
  success: boolean;
  message: string;
  fileId?: string;
  jsonFileId?: string;
  needsReauth?: boolean;
}> {
  const tenantId = options?.tenantId ?? activeDriveTenantId;
  const mode = options?.mode || 'manual';
  const config = getDriveSyncConfig(tenantId);
  const token = options?.accessToken || cachedAccessToken;

  if (!token) {
    if (mode === 'auto') {
      return {
        success: false,
        needsReauth: true,
        message: 'Google Drive not connected for auto-sync.',
      };
    }
    return {
      success: false,
      needsReauth: true,
      message: 'Please click "Sign in with Google" first to save your backup to your Google Drive.',
    };
  }

  try {
    const dateStr = new Date().toISOString().slice(0, 10);
    const stampStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const safeName =
      (workbookData.company.name || 'RSS_Account_Ledger')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'RSS_Account_Ledger';

    const folderId = await verifyOrCreateBackupFolder(
      token,
      workbookData.company.name || 'Workspace',
      tenantId,
      config.folderId
    );

    const commonProps: Record<string, string> = {
      rssApp: 'rss-account-ledger',
      companyName: (workbookData.company.name || 'Workspace').slice(0, 80),
      ...(tenantId ? { tenantId } : {}),
    };

    // 1. Upload formatted Excel (.xlsx) report workbook
    const wb = buildExcelWorkbook(workbookData);
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const xlsxBlob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const xlsxFileName =
      mode === 'auto'
        ? `${safeName}_AutoSync_Ledger.xlsx`
        : `${safeName}_Ledger_${stampStr}.xlsx`;

    const xlsxResult = await uploadOrUpdateDriveFile({
      token,
      fileName: xlsxFileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      blob: xlsxBlob,
      folderId,
      updateFileId: mode === 'auto' ? config.autoSyncXlsxFileId : undefined,
      appProperties: { ...commonProps, backupKind: 'excel' },
    });

    if (xlsxResult.status === 401 || xlsxResult.status === 403) {
      cachedAccessToken = null;
      saveDriveSyncConfig({ ...config, lastSyncStatus: 'failed' }, tenantId);
      return {
        success: false,
        needsReauth: true,
        message: 'Google Drive session expired. Please click "Sign in with Google" to reconnect.',
      };
    }

    if (!xlsxResult.ok) {
      throw new Error(`Google Drive API error (${xlsxResult.status}): ${xlsxResult.errorText}`);
    }

    // 2. Upload full restorable JSON snapshot (.json) so customer can 1-click restore everything
    let jsonFileId = mode === 'auto' ? config.autoSyncJsonFileId : undefined;
    if (options?.backupPayload) {
      const jsonBlob = new Blob([JSON.stringify(options.backupPayload, null, 2)], {
        type: 'application/json',
      });
      const jsonFileName =
        mode === 'auto'
          ? `${safeName}_AutoSync_FullBackup.json`
          : `${safeName}_FullBackup_${dateStr}_${stampStr}.json`;

      const jsonResult = await uploadOrUpdateDriveFile({
        token,
        fileName: jsonFileName,
        mimeType: 'application/json',
        blob: jsonBlob,
        folderId,
        updateFileId: mode === 'auto' ? config.autoSyncJsonFileId : undefined,
        appProperties: { ...commonProps, backupKind: 'full-json' },
      });

      if (jsonResult.status === 401 || jsonResult.status === 403) {
        cachedAccessToken = null;
        saveDriveSyncConfig({ ...config, lastSyncStatus: 'failed' }, tenantId);
        return {
          success: false,
          needsReauth: true,
          message: 'Google Drive session expired while uploading the full backup. Please reconnect and try again.',
        };
      }
      if (!jsonResult.ok || !jsonResult.fileId) {
        throw new Error(`Full JSON backup upload failed (${jsonResult.status || 'unknown'}): ${jsonResult.errorText || 'Google Drive did not return a backup file ID.'}`);
      }
      jsonFileId = jsonResult.fileId;
    }

    const nowIso = new Date().toISOString();
    saveDriveSyncConfig(
      {
        ...config,
        enabled: true,
        folderId: folderId || config.folderId,
        lastSyncedAt: nowIso,
        lastSyncStatus: 'success',
        lastFileId: xlsxResult.fileId || config.lastFileId,
        lastJsonFileId: jsonFileId || config.lastJsonFileId,
        ...(mode === 'auto'
          ? {
              autoSyncXlsxFileId: xlsxResult.fileId || config.autoSyncXlsxFileId,
              autoSyncJsonFileId: jsonFileId || config.autoSyncJsonFileId,
            }
          : {}),
      },
      tenantId
    );

    return {
      success: true,
      message: options?.backupPayload
        ? `Backed up complete ledger (.json + .xlsx) to Google Drive!`
        : `Backed up Excel workbook (${xlsxFileName}) to Google Drive!`,
      fileId: xlsxResult.fileId,
      jsonFileId,
    };
  } catch (err: any) {
    console.error('Google Drive backup error:', err);
    saveDriveSyncConfig({ ...config, lastSyncStatus: 'failed' }, tenantId);
    if (typeof window !== 'undefined' && mode === 'auto') {
      window.dispatchEvent(new CustomEvent('rss-ledger-drive-sync-error', {
        detail: err?.message || 'Automatic Google Drive backup failed.',
      }));
    }
    return {
      success: false,
      message: err?.message || 'Google Drive backup failed.',
    };
  }
}

export async function listGoogleDriveBackups(
  tenantId?: string | null,
  accessToken?: string
): Promise<{
  files: GoogleDriveBackupFileItem[];
  needsReauth?: boolean;
  error?: string;
}> {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    return { files: [], needsReauth: true, error: 'Sign in with Google to view Drive backups.' };
  }

  try {
    const q = `trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      q
    )}&orderBy=modifiedTime desc&pageSize=30&fields=files(id,name,mimeType,modifiedTime,size,webViewLink,appProperties)`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      return {
        files: [],
        needsReauth: true,
        error: 'Google Drive session expired. Please sign in again.',
      };
    }

    if (!res.ok) {
      const txt = await res.text();
      return { files: [], error: `Unable to list Drive backups (${res.status}): ${txt}` };
    }

    const data = (await res.json()) as {
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        modifiedTime: string;
        size?: string;
        webViewLink?: string;
        appProperties?: Record<string, string>;
      }>;
    };

    const items: GoogleDriveBackupFileItem[] = (data.files || [])
      .filter((f) => {
        const props = f.appProperties || {};
        // Filter out another tenant's tagged files if signed into a shared Google account
        if (tenantId && props.tenantId && props.tenantId !== tenantId) {
          return false;
        }
        return (
          props.rssApp === 'rss-account-ledger' ||
          f.name.endsWith('.json') ||
          f.name.endsWith('.xlsx')
        );
      })
      .map((f) => {
        const props = f.appProperties || {};
        const isJson =
          props.backupKind === 'full-json' ||
          f.name.toLowerCase().endsWith('.json') ||
          f.mimeType.includes('json');
        return {
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          modifiedTime: f.modifiedTime,
          size: f.size,
          webViewLink: f.webViewLink,
          tenantId: props.tenantId,
          companyName: props.companyName,
          backupKind: isJson ? 'full-json' : 'excel',
        };
      });

    return { files: items };
  } catch (err: any) {
    return { files: [], error: err?.message || 'Failed to load Google Drive backups.' };
  }
}

export async function downloadGoogleDriveBackupText(
  fileId: string,
  accessToken?: string
): Promise<{ text?: string; needsReauth?: boolean; error?: string }> {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    return { needsReauth: true, error: 'Google Drive sign-in required.' };
  }

  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }
    );

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      return { needsReauth: true, error: 'Google Drive session expired. Please reconnect.' };
    }

    if (!res.ok) {
      return { error: `Failed to download backup from Google Drive (${res.status}).` };
    }

    return { text: await res.text() };
  } catch (err: any) {
    return { error: err?.message || 'Network error while downloading from Google Drive.' };
  }
}

export async function deleteGoogleDriveBackupFile(
  fileId: string,
  accessToken?: string
): Promise<{ ok: boolean; needsReauth?: boolean; error?: string }> {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    return { ok: false, needsReauth: true, error: 'Google Drive sign-in required.' };
  }

  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      return { ok: false, needsReauth: true, error: 'Google Drive session expired. Please reconnect.' };
    }

    if (!res.ok && res.status !== 204) {
      return { ok: false, error: `Failed to delete file from Google Drive (${res.status}).` };
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to delete Google Drive backup.' };
  }
}

export function triggerAutoSyncOnEveryChange(
  workbookData: ExcelWorkbookData,
  options?: {
    tenantId?: string | null;
    buildBackupPayload?: () => LedgerBackupPayload;
  }
) {
  const tenantId = options?.tenantId ?? activeDriveTenantId;
  const config = getDriveSyncConfig(tenantId);
  if (!config.enabled || !cachedAccessToken) return;

  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
  }

  autoSyncDebounceTimer = setTimeout(async () => {
    try {
      if (!cachedAccessToken) return;
      await backupToGoogleDrive(workbookData, {
        accessToken: cachedAccessToken,
        tenantId,
        backupPayload: options?.buildBackupPayload?.(),
        mode: 'auto',
      });
    } catch {
      // silent background sync
    }
  }, 5000);
}
