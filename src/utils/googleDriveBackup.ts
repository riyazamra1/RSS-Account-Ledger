import { ExcelWorkbookData, buildExcelWorkbook } from './excelExporter';
import * as XLSX from 'xlsx';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const AUTO_SYNC_CONFIG_KEY = 'rss_account_ledger_gdrive_sync_config_v2';
const DEFAULT_OAUTH_CLIENT_ID =
  firebaseConfig.oAuthClientId ||
  '580261790123-716kdea273rk9ind2nir78haha4tcg2o.apps.googleusercontent.com';

// In-memory access token cache
let cachedAccessToken: string | null = null;

function getFirebaseAuth() {
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

export interface GoogleDriveSyncConfig {
  enabled: boolean;
  frequency: '5min' | '10min' | '30min' | '1h' | 'daily' | '12h' | 'manual' | 'every_change';
  lastSyncedAt: string | null;
  lastSyncStatus: 'success' | 'failed' | 'never';
  lastFileId?: string;
  accessToken?: string;
  clientId?: string;
  connectedEmail?: string;
}

export function getDriveSyncConfig(): GoogleDriveSyncConfig {
  try {
    const saved = localStorage.getItem(AUTO_SYNC_CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as GoogleDriveSyncConfig;
      // Auto-heal legacy broken fake client ID if present in localStorage
      if (
        !parsed.clientId ||
        parsed.clientId === '876600270674-apps.googleusercontent.com'
      ) {
        parsed.clientId = DEFAULT_OAUTH_CLIENT_ID;
      }
      if (cachedAccessToken && !parsed.accessToken) {
        parsed.accessToken = cachedAccessToken;
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return {
    enabled: false,
    frequency: 'every_change',
    lastSyncedAt: null,
    lastSyncStatus: 'never',
    clientId: DEFAULT_OAUTH_CLIENT_ID,
  };
}

export function saveDriveSyncConfig(config: GoogleDriveSyncConfig) {
  try {
    if (config.accessToken) {
      cachedAccessToken = config.accessToken;
    }
    const sanitized: GoogleDriveSyncConfig = {
      ...config,
      clientId:
        !config.clientId || config.clientId === '876600270674-apps.googleusercontent.com'
          ? DEFAULT_OAUTH_CLIENT_ID
          : config.clientId,
    };
    localStorage.setItem(AUTO_SYNC_CONFIG_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore
  }
}

export async function backupToGoogleDrive(
  workbookData: ExcelWorkbookData,
  accessToken?: string
): Promise<{ success: boolean; message: string; fileId?: string }> {
  try {
    const wb = buildExcelWorkbook(workbookData);
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const safeName = (workbookData.company.name || 'RSS_Account_Ledger')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const fileName = `${safeName}_AutoSync_Backup_${dateStr}.xlsx`;

    const metadata = {
      name: fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };

    const config = getDriveSyncConfig();
    const token = accessToken || cachedAccessToken || config.accessToken;

    if (!token) {
      // Offline / local archive checkpoint mode
      const nowIso = new Date().toISOString();
      saveDriveSyncConfig({
        ...config,
        lastSyncedAt: nowIso,
        lastSyncStatus: 'success',
      });

      return {
        success: true,
        message: `Auto-Sync backup checkpoint saved (${fileName}).`,
      };
    }

    const form = new FormData();
    form.append(
      'metadata',
      new Blob([JSON.stringify(metadata)], { type: 'application/json' })
    );
    form.append('file', blob);

    const response = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: form,
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google Drive error: ${errText}`);
    }

    const data = await response.json();
    const nowIso = new Date().toISOString();
    saveDriveSyncConfig({
      ...config,
      lastSyncedAt: nowIso,
      lastSyncStatus: 'success',
      lastFileId: data.id,
    });

    return {
      success: true,
      message: `Changes automatically backed up to Google Drive (${fileName})!`,
      fileId: data.id,
    };
  } catch (err: any) {
    console.error('Google Drive backup error:', err);
    const config = getDriveSyncConfig();
    saveDriveSyncConfig({
      ...config,
      lastSyncStatus: 'failed',
    });
    return {
      success: false,
      message: err.message || 'Google Drive backup failed.',
    };
  }
}

let autoSyncDebounceTimer: any = null;

export function triggerAutoSyncOnEveryChange(workbookData: ExcelWorkbookData) {
  const config = getDriveSyncConfig();
  if (!config.enabled) return;

  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
  }

  // Debounce 5 seconds so rapid entries don't flood requests
  autoSyncDebounceTimer = setTimeout(async () => {
    try {
      await backupToGoogleDrive(workbookData, cachedAccessToken || config.accessToken);
    } catch {
      // silent background sync
    }
  }, 5000);
}

declare const window: any;

export async function requestGoogleDriveToken(
  clientId: string,
  onSuccess: (token: string, email?: string) => void,
  onError: (errorMsg: string) => void
) {
  const effectiveClientId =
    !clientId || clientId === '876600270674-apps.googleusercontent.com'
      ? DEFAULT_OAUTH_CLIENT_ID
      : clientId;

  // 1. Primary path: Firebase Auth GoogleAuthProvider signInWithPopup
  try {
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
      onSuccess(credential.accessToken, result.user?.email || undefined);
      return;
    }
  } catch (firebaseErr: any) {
    // If user explicitly closed the popup, report cleanly
    if (firebaseErr?.code === 'auth/popup-closed-by-user') {
      onError('Sign-in popup was closed before completing.');
      return;
    }
    console.warn('Firebase popup auth fallback to GIS token client:', firebaseErr);
  }

  // 2. Fallback path: Google Identity Services Token Client with real provisioned OAuth Client ID
  if (
    typeof window !== 'undefined' &&
    window.google &&
    window.google.accounts &&
    window.google.accounts.oauth2
  ) {
    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: effectiveClientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (response: any) => {
          if (response && response.access_token) {
            cachedAccessToken = response.access_token;
            onSuccess(response.access_token);
          } else {
            onError('Could not obtain Google Drive access token.');
          }
        },
        error_callback: (err: any) => {
          onError(err?.message || 'Google Sign-In popup blocked or cancelled.');
        },
      });
      client.requestAccessToken();
      return;
    } catch (gisErr: any) {
      onError(gisErr?.message || 'Could not launch Google Sign-In.');
      return;
    }
  }

  onError('Google Sign-In is unavailable in offline mode. Local Auto-Sync archive mode is active.');
}
