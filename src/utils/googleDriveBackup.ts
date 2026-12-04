import { ExcelWorkbookData, buildExcelWorkbook } from './excelExporter';
import { LedgerBackupPayload } from './backupRestore';
import * as XLSX from 'xlsx';
const AUTO_SYNC_CONFIG_PREFIX = 'rss_account_ledger_gdrive_sync_config_v3';
const DEFAULT_OAUTH_CLIENT_ID =
  '323106086007-tio6g15u275i77hhb772pt8adc8fvos8.apps.googleusercontent.com';

const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

// Keep the short-lived Google token per tenant in tab storage. This survives
// refresh and Ledger logout/login without storing a long-lived Google credential.
const DRIVE_TOKEN_SESSION_PREFIX = 'rss_account_ledger_gdrive_token_v1_';
let cachedAccessToken: string | null = null;
let cachedAccessTokenTenantId: string | null = null;
let cachedAccessTokenExpiresAt = 0;
let cachedConnectedEmail: string | null = null;
let activeDriveTenantId: string | null = null;
let isSigningIn = false;
let driveRestoreInFlight: Promise<boolean> | null = null;
let lastDriveRestoreAttemptAt = 0;
let autoSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function driveTokenStorageKey(tenantId: string): string {
  return `${DRIVE_TOKEN_SESSION_PREFIX}${tenantId}`;
}

function clearCachedDriveToken(tenantId?: string | null): void {
  if (tenantId) {
    try { sessionStorage.removeItem(driveTokenStorageKey(tenantId)); } catch {}
  }
  if (!tenantId || cachedAccessTokenTenantId === tenantId) {
    cachedAccessToken = null;
    cachedAccessTokenTenantId = null;
    cachedAccessTokenExpiresAt = 0;
  }
}

function cacheDriveToken(token: string, tenantId: string, expiresInSeconds?: number): void {
  const expiresAt = Date.now() + Math.max(60, Number(expiresInSeconds) || 3600) * 1000;
  cachedAccessToken = token;
  cachedAccessTokenTenantId = tenantId;
  cachedAccessTokenExpiresAt = expiresAt;
  try {
    sessionStorage.setItem(driveTokenStorageKey(tenantId), JSON.stringify({ token, expiresAt }));
  } catch {
    // Keep the token in memory if browser storage is unavailable.
  }
}

function restoreCachedDriveToken(tenantId: string): void {
  try {
    const raw = sessionStorage.getItem(driveTokenStorageKey(tenantId));
    if (!raw) return;
    const saved = JSON.parse(raw) as { token?: string; expiresAt?: number };
    if (typeof saved.token === 'string' && saved.token && Number(saved.expiresAt) > Date.now() + 30000) {
      cachedAccessToken = saved.token;
      cachedAccessTokenTenantId = tenantId;
      cachedAccessTokenExpiresAt = Number(saved.expiresAt);
    } else {
      sessionStorage.removeItem(driveTokenStorageKey(tenantId));
    }
  } catch {
    // Ignore malformed or unavailable tab storage.
  }
}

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
  if (tenantId === null) {
    // Ledger logout is not a Google Drive disconnect.
    activeDriveTenantId = null;
    if (autoSyncDebounceTimer) {
      clearTimeout(autoSyncDebounceTimer);
      autoSyncDebounceTimer = null;
    }
    return;
  }
  if (cachedAccessToken && cachedAccessTokenTenantId !== tenantId) {
    cachedAccessToken = null;
    cachedAccessTokenTenantId = null;
    cachedAccessTokenExpiresAt = 0;
    cachedConnectedEmail = null;
  }
  activeDriveTenantId = tenantId;
  if (!cachedAccessToken) restoreCachedDriveToken(tenantId);
}

export function getGoogleDriveAccessToken(): string | null {
  if (!activeDriveTenantId) return null;
  if (
    cachedAccessToken &&
    cachedAccessTokenTenantId === activeDriveTenantId &&
    cachedAccessTokenExpiresAt > Date.now() + 30000
  ) {
    return cachedAccessToken;
  }
  clearCachedDriveToken(activeDriveTenantId);
  restoreCachedDriveToken(activeDriveTenantId);
  return cachedAccessToken && cachedAccessTokenExpiresAt > Date.now() + 30000
    ? cachedAccessToken
    : null;
}

export function isGoogleDriveConnected(): boolean {
  return Boolean(cachedAccessToken);
}

export function getGoogleDriveConnectedEmail(): string | null {
  return cachedConnectedEmail || null;
}

export function getDriveSyncConfig(tenantId?: string | null): GoogleDriveSyncConfig {
  try {
    const saved = localStorage.getItem(getSyncConfigStorageKey(tenantId));
    if (saved) {
      const parsed = JSON.parse(saved) as GoogleDriveSyncConfig & { accessToken?: string };
      const { accessToken: _legacyToken, ...cleanConfig } = parsed;
      if (!cleanConfig.clientId || cleanConfig.clientId !== DEFAULT_OAUTH_CLIENT_ID) {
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
      clientId: DEFAULT_OAUTH_CLIENT_ID,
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
 * Primary Google Drive sign-in via Google Identity Services.
 * MUST be called directly inside a user click event handler without any preceding await.
 */
export function signInWithGoogleDrive(
  tenantId?: string | null
): Promise<GoogleDriveSignInResult> {
  if (tenantId) activeDriveTenantId = tenantId;
  isSigningIn = true;

  // Use Google Identity Services directly. This avoids Firebase's
  // authorized-domain and provider-enable requirements for Drive OAuth.
  return new Promise((resolve, reject) => {
    signInWithGoogleDriveGIS(
      (accessToken, email) => {
        isSigningIn = false;
        resolve({ accessToken, email });
      },
      (message) => {
        isSigningIn = false;
        const error: GoogleDriveAuthError = new Error(message);
        error.canTryDirectGIS = false;
        reject(error);
      },
      tenantId
    );
  });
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
      client_id: config.clientId || DEFAULT_OAUTH_CLIENT_ID,
      scope: GOOGLE_DRIVE_SCOPES.join(' '),
      callback: async (response: any) => {
        if (response?.error) {
          onError(response.error_description || response.error || 'Google authorization failed.');
          return;
        }
        if (response?.access_token) {
          const tokenTenantId = tenantId || activeDriveTenantId;
          if (!tokenTenantId) {
            onError('Select a Ledger company before connecting Google Drive.');
            return;
          }
          cacheDriveToken(response.access_token, tokenTenantId, Number(response.expires_in) || 3600);
          lastDriveRestoreAttemptAt = 0;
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

    client.requestAccessToken({ prompt: '' });
  } catch (err: any) {
    onError(err?.message || 'Unable to launch Google OAuth popup.');
  }
}

/**
 * Re-acquire an expired Google access token silently when the user has already
 * granted this app Drive access. No new consent screen is requested.
 */
export function restoreGoogleDriveConnection(tenantId: string): Promise<boolean> {
  setActiveDriveTenant(tenantId);
  if (getGoogleDriveAccessToken()) return Promise.resolve(true);
  const config = getDriveSyncConfig(tenantId);
  if (!config.enabled || !config.connectedEmail) return Promise.resolve(false);
  if (driveRestoreInFlight) return driveRestoreInFlight;
  if (Date.now() - lastDriveRestoreAttemptAt < 60000) return Promise.resolve(false);
  if (typeof window === 'undefined' || !window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(false);
  }

  lastDriveRestoreAttemptAt = Date.now();
  driveRestoreInFlight = new Promise<boolean>((resolve) => {
    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: config.clientId || DEFAULT_OAUTH_CLIENT_ID,
        scope: GOOGLE_DRIVE_SCOPES.join(' '),
        callback: async (response: any) => {
          if (!response?.access_token) {
            resolve(false);
            return;
          }
          cacheDriveToken(response.access_token, tenantId, Number(response.expires_in) || 3600);
          const email = await fetchDriveAccountEmail(response.access_token);
          if (email) cachedConnectedEmail = email;
          saveDriveSyncConfig(
            { ...getDriveSyncConfig(tenantId), enabled: true, connectedEmail: email || config.connectedEmail },
            tenantId
          );
          resolve(true);
        },
        error_callback: () => resolve(false),
      });
      client.requestAccessToken({ prompt: '' });
    } catch {
      resolve(false);
    }
  }).finally(() => {
    driveRestoreInFlight = null;
  });
  return driveRestoreInFlight;
}

export async function signOutGoogleDrive(tenantId?: string | null): Promise<void> {
  clearCachedDriveToken(tenantId || activeDriveTenantId);
  cachedConnectedEmail = null;
  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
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

    if (xlsxResult.status === 401) {
      clearCachedDriveToken(tenantId || activeDriveTenantId);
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

      if (jsonResult.ok && jsonResult.fileId) {
        jsonFileId = jsonResult.fileId;
      }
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

    if (res.status === 401) {
      clearCachedDriveToken(tenantId || activeDriveTenantId);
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

    if (res.status === 401) {
      clearCachedDriveToken(activeDriveTenantId);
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

    if (res.status === 401) {
      clearCachedDriveToken(activeDriveTenantId);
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
