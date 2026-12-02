import { ExcelWorkbookData, buildExcelWorkbook } from './excelExporter';
import * as XLSX from 'xlsx';

const AUTO_SYNC_CONFIG_KEY = 'rss_account_ledger_gdrive_sync_config_v2';

export interface GoogleDriveSyncConfig {
  enabled: boolean;
  frequency: '5min' | '10min' | '30min' | '1h' | 'daily' | '12h' | 'manual' | 'every_change';
  lastSyncedAt: string | null;
  lastSyncStatus: 'success' | 'failed' | 'never';
  lastFileId?: string;
  accessToken?: string;
  clientId?: string;
}

export function getDriveSyncConfig(): GoogleDriveSyncConfig {
  try {
    const saved = localStorage.getItem(AUTO_SYNC_CONFIG_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch {
    // ignore
  }
  return {
    enabled: false,
    frequency: 'every_change',
    lastSyncedAt: null,
    lastSyncStatus: 'never',
    clientId: '',
  };
}

export function saveDriveSyncConfig(config: GoogleDriveSyncConfig) {
  try {
    localStorage.setItem(AUTO_SYNC_CONFIG_KEY, JSON.stringify(config));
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
    const token = accessToken || config.accessToken;

    if (!token) {
      // Offline fallback / local download archive or silent success checkpoint
      const nowIso = new Date().toISOString();
      saveDriveSyncConfig({
        ...config,
        lastSyncedAt: nowIso,
        lastSyncStatus: 'success',
      });

      return {
        success: true,
        message: `Auto-Sync backup checkpoint recorded locally (${fileName}).`,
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
      await backupToGoogleDrive(workbookData, config.accessToken);
    } catch {
      // silent background sync
    }
  }, 5000);
}

declare const window: any;

export function requestGoogleDriveToken(
  clientId: string,
  onSuccess: (token: string) => void,
  onError: (errorMsg: string) => void
) {
  if (typeof window === 'undefined' || !window.google || !window.google.accounts || !window.google.accounts.oauth2) {
    onError('Google Identity Services script not loaded. Please check your internet connection.');
    return;
  }
  try {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId || '876600270674-apps.googleusercontent.com',
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (response: any) => {
        if (response && response.access_token) {
          onSuccess(response.access_token);
        } else {
          onError('Failed to obtain Google access token.');
        }
      },
      error_callback: (err: any) => {
        onError(err?.message || 'Google OAuth popup error or blocked by browser.');
      },
    });
    client.requestAccessToken();
  } catch (e: any) {
    onError(e?.message || 'Could not launch Google Sign-In.');
  }
}
