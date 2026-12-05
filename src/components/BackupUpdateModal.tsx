import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  BackupSummary,
  LedgerBackupPayload,
  LocalRecoveryPoint,
  validateBackupFileText,
  exportBackupToFile,
  decryptBackupText,
  getLocalRecoveryPoints,
  saveLocalRecoveryPoint,
  deleteLocalRecoveryPoint,
} from '../utils/backupRestore';
import {
  getDriveSyncConfig,
  getGoogleDriveAccessToken,
  saveDriveSyncConfig,
  GoogleDriveSyncConfig,
  GoogleDriveBackupFileItem,
  isGoogleDriveConnected,
  getGoogleDriveConnectedEmail,
  signInWithGoogleDriveGIS,
  signOutGoogleDrive,
  listGoogleDriveBackups,
  downloadGoogleDriveBackupText,
  deleteGoogleDriveBackupFile,
} from '../utils/googleDriveBackup';
import { AppUpdateState, hasRealUpdateAvailable } from '../utils/appUpdater';
import { RSSLogo } from './RSSLogo';
import {
  X,
  HardDriveDownload,
  Upload,
  RotateCcw,
  Cloud,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  History,
  Trash2,
  Download,
  Sparkles,
  FileJson,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';

interface BackupUpdateModalProps {
  isOpen: boolean;
  tenantId?: string;
  companyName?: string;
  initialTab?: 'backup' | 'update';
  onClose: () => void;
  buildCurrentBackup: (includeUsers: boolean) => LedgerBackupPayload;
  onRestoreBackup: (
    payload: LedgerBackupPayload,
    options: { restoreUsers: boolean; sourceLabel: string }
  ) => Promise<void> | void;
  onGoogleDriveBackup: (accessToken?: string, password?: string) => Promise<{ success: boolean; message: string; needsReauth?: boolean }> | void;
  updateState: AppUpdateState;
  onCheckForUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdateNow: () => void;
  onToggleAutoCheck: (enabled: boolean) => void;
  onBackupDownloaded?: (fileName: string) => void;
}

export const BackupUpdateModal: React.FC<BackupUpdateModalProps> = ({
  isOpen,
  tenantId,
  companyName,
  initialTab = 'backup',
  onClose,
  buildCurrentBackup,
  onRestoreBackup,
  onGoogleDriveBackup,
  updateState,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdateNow,
  onToggleAutoCheck,
  onBackupDownloaded,
}) => {
  const [activeTab, setActiveTab] = useState<'backup' | 'update'>(initialTab);
  const [includeUsersInBackup, setIncludeUsersInBackup] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isBackingUpDrive, setIsBackingUpDrive] = useState(false);
  const [lastBackupLink, setLastBackupLink] = useState<{
    fileName: string;
    downloadUrl: string;
  } | null>(null);

  const [driveConfig, setDriveConfig] = useState<GoogleDriveSyncConfig>(() =>
    getDriveSyncConfig(tenantId)
  );
  const [isDriveConnected, setIsDriveConnected] = useState<boolean>(() =>
    isGoogleDriveConnected()
  );
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);

  // Customer Google Drive backup file list state
  const [driveFiles, setDriveFiles] = useState<GoogleDriveBackupFileItem[]>([]);
  const [isLoadingDriveFiles, setIsLoadingDriveFiles] = useState(false);
  const [driveBusyFileId, setDriveBusyFileId] = useState<string | null>(null);
  const [confirmDeleteDriveFile, setConfirmDeleteDriveFile] =
    useState<GoogleDriveBackupFileItem | null>(null);

  // Restore state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: LedgerBackupPayload;
    summary: BackupSummary;
  } | null>(null);
  const [restoreUsersFlag, setRestoreUsersFlag] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Local recovery points (scoped per customer tenantId)
  const [recoveryPoints, setRecoveryPoints] = useState<LocalRecoveryPoint[]>([]);
  const [confirmPointId, setConfirmPointId] = useState<string | null>(null);

  const loadDriveFilesList = useCallback(async () => {
    if (!isGoogleDriveConnected()) {
      setDriveFiles([]);
      return;
    }
    setIsLoadingDriveFiles(true);
    try {
      const res = await listGoogleDriveBackups(tenantId);
      if (res.needsReauth) {
        setIsDriveConnected(false);
      }
      if (res.error && !res.needsReauth) {
        setRestoreError(res.error);
      }
      setDriveFiles(res.files);
    } finally {
      setIsLoadingDriveFiles(false);
    }
  }, [tenantId]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setRecoveryPoints(getLocalRecoveryPoints(tenantId));
      setDriveConfig(getDriveSyncConfig(tenantId));
      const connected = isGoogleDriveConnected();
      setIsDriveConnected(connected);
      setRestoreError(null);
      setStatusMessage(null);
      setPendingRestore(null);
      setConfirmPointId(null);
      setConfirmDeleteDriveFile(null);
      if (connected) {
        void loadDriveFilesList();
      } else {
        setDriveFiles([]);
      }
    }
  }, [isOpen, initialTab, tenantId, loadDriveFilesList]);

  if (!isOpen) return null;

  const handleDownloadLocalBackup = async () => {
    setIsExporting(true);
    setRestoreError(null);
    setStatusMessage(null);
    try {
      const password = window.prompt('Set a backup password (minimum 8 characters). Keep it safe; it cannot be recovered.');
      if (password === null) return;
      if (password.length < 8) throw new Error('Backup password must contain at least 8 characters.');
      const payload = buildCurrentBackup(includeUsersInBackup);
      const updatedPoints = saveLocalRecoveryPoint('Manual Full Backup', payload, tenantId);
      setRecoveryPoints(updatedPoints);

      const result = await exportBackupToFile(payload, password);
      setLastBackupLink({
        fileName: result.fileName,
        downloadUrl: result.downloadUrl,
      });
      setStatusMessage(`Backup created and saved as ${result.fileName}.`);
      onBackupDownloaded?.(result.fileName);
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'Failed to create encrypted backup file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveCheckpointOnly = () => {
    const payload = buildCurrentBackup(false);
    const updatedPoints = saveLocalRecoveryPoint('Quick Local Snapshot', payload, tenantId);
    setRecoveryPoints(updatedPoints);
    setStatusMessage('Quick recovery checkpoint saved locally for this workspace.');
    setRestoreError(null);
  };

  const handleTriggerGoogleDriveBackup = async () => {
    setRestoreError(null);
    setStatusMessage(null);
    const password = window.prompt('Set or enter the password for your encrypted Google Drive backup (minimum 8 characters).');
    if (password === null) return;
    if (password.length < 8) { setRestoreError('Backup password must contain at least 8 characters.'); return; }
    setIsBackingUpDrive(true);

    // Reuse the active OAuth token when the Drive session is already connected.
    // Only launch Google authorization when no in-memory token is available.
    const runBackup = async (token: string, email?: string) => {
      const updated: GoogleDriveSyncConfig = {
        ...getDriveSyncConfig(tenantId),
        enabled: true,
        connectedEmail: email || getGoogleDriveConnectedEmail() || driveConfig.connectedEmail,
      };
      setDriveConfig(updated);
      saveDriveSyncConfig(updated, tenantId);
      setIsDriveConnected(true);

      const res = await onGoogleDriveBackup(token, password);
      setDriveConfig(getDriveSyncConfig(tenantId));
      if (res && typeof res === 'object') {
        if (res.success) {
          setStatusMessage(res.message);
          await loadDriveFilesList();
        } else {
          setRestoreError(res.message);
          if (res.needsReauth) setIsDriveConnected(false);
        }
      } else {
        await loadDriveFilesList();
      }
    };

    const activeToken = getGoogleDriveAccessToken();
    if (activeToken) {
      try {
        await runBackup(activeToken);
      } catch (err) {
        setRestoreError(err instanceof Error ? err.message : 'Google Drive backup failed.');
      } finally {
        setIsBackingUpDrive(false);
      }
      return;
    }

    // No active token (for example after a page reload): authorize from this click.
    signInWithGoogleDriveGIS(
      async (token, email) => {
        try {
          await runBackup(token, email);
        } catch (err) {
          setRestoreError(err instanceof Error ? err.message : 'Google Drive backup failed.');
        } finally {
          setIsBackingUpDrive(false);
        }
      },
      (errMsg) => {
        setIsDriveConnected(false);
        setRestoreError(errMsg);
        setIsBackingUpDrive(false);
      },
      tenantId
    );
  };

  const handlePreviewDriveBackupRestore = async (file: GoogleDriveBackupFileItem) => {
    setRestoreError(null);
    setStatusMessage(null);
    setDriveBusyFileId(file.id);
    try {
      const dl = await downloadGoogleDriveBackupText(file.id);
      if (dl.needsReauth) {
        setIsDriveConnected(false);
        setRestoreError(dl.error || 'Google Drive session expired. Please sign in again.');
        return;
      }
      if (!dl.text) {
        setRestoreError(dl.error || 'Unable to download backup from Google Drive.');
        return;
      }
      const password = window.prompt('Enter the password for this encrypted backup.');
      if (password === null) return;
      const decrypted = await decryptBackupText(dl.text, password);
      const parsed = validateBackupFileText(decrypted);
      if (!parsed.valid) {
        setRestoreError(parsed.error);
        return;
      }
      setPendingRestore({
        fileName: `${file.name} (Google Drive)`,
        payload: parsed.payload,
        summary: parsed.summary,
      });
      setRestoreUsersFlag(false);
      setStatusMessage(
        `Loaded "${file.name}" from Google Drive. Review the summary below and click Confirm & Restore Backup.`
      );
    } finally {
      setDriveBusyFileId(null);
    }
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!confirmDeleteDriveFile) return;
    const target = confirmDeleteDriveFile;
    setDriveBusyFileId(target.id);
    setRestoreError(null);
    setStatusMessage(null);
    try {
      const res = await deleteGoogleDriveBackupFile(target.id);
      if (res.needsReauth) {
        setIsDriveConnected(false);
        setRestoreError(res.error || 'Google Drive session expired. Please sign in again.');
        return;
      }
      if (!res.ok) {
        setRestoreError(res.error || 'Unable to delete Google Drive backup.');
        return;
      }
      setDriveFiles((prev) => prev.filter((f) => f.id !== target.id));
      setConfirmDeleteDriveFile(null);
      setStatusMessage(`Removed "${target.name}" from your Google Drive.`);
    } finally {
      setDriveBusyFileId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    setStatusMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      void (async () => {
        try {
          const password = window.prompt('Enter the password for this encrypted backup.');
          if (password === null) return;
          const decrypted = await decryptBackupText(text, password);
          const result = validateBackupFileText(decrypted, file.size);
          if (!result.valid) { setPendingRestore(null); setRestoreError(result.error); return; }
          setPendingRestore({ fileName: file.name, payload: result.payload, summary: result.summary });
          setRestoreUsersFlag(false);
        } catch (error) {
          setPendingRestore(null);
          setRestoreError(error instanceof Error ? error.message : 'Unable to decrypt backup.');
        }
      })();
    };
    reader.onerror = () => {
      setRestoreError('Unable to read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmFileRestore = async () => {
    if (!pendingRestore) return;
    const safetySnapshot = buildCurrentBackup(false);
    const nextPoints = saveLocalRecoveryPoint(
      'Pre-Restore Safety Snapshot',
      safetySnapshot,
      tenantId
    );
    setRecoveryPoints(nextPoints);

    try {
      await onRestoreBackup(pendingRestore.payload, {
        restoreUsers: restoreUsersFlag && pendingRestore.summary.includesUsers,
        sourceLabel: pendingRestore.fileName,
      });
      setStatusMessage(`Restored and saved ledger data from "${pendingRestore.fileName}".`);
      setPendingRestore(null);
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'Restore could not be saved to Neon.');
    }
  };

  const handleRestoreRecoveryPoint = async (point: LocalRecoveryPoint) => {
    const safetySnapshot = buildCurrentBackup(false);
    const nextPoints = saveLocalRecoveryPoint(
      'Pre-Restore Safety Snapshot',
      safetySnapshot,
      tenantId
    );
    setRecoveryPoints(nextPoints);

    try {
      await onRestoreBackup(point.payload, {
        restoreUsers: false,
        sourceLabel: `Local Snapshot (${point.label})`,
      });
      setConfirmPointId(null);
      setStatusMessage(`Restored and saved local recovery snapshot: "${point.label}".`);
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'Recovery snapshot could not be saved to Neon.');
    }
  };

  const handleDeleteRecoveryPoint = (id: string) => {
    setRecoveryPoints(deleteLocalRecoveryPoint(id, tenantId));
  };

  const formatIsoTime = (iso: string | null) => {
    if (!iso) return 'Never';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  const formatFileSize = (size?: string) => {
    const bytes = Number(size);
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const hasUpdateReady =
    hasRealUpdateAvailable(updateState) || updateState.status === 'downloading';

  const connectedEmailDisplay =
    getGoogleDriveConnectedEmail() || driveConfig.connectedEmail;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <RSSLogo size={38} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {companyName ? `${companyName} — Backup & Restore` : 'Backup, Restore & Auto-Update'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Isolated customer backups (Local + Personal Google Drive) &amp; in-place updates
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
            aria-label="Close backup and update modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'backup'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Backup &amp; Google Drive</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('update')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'update'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Auto-Update (v{updateState.currentVersion})</span>
            {hasUpdateReady && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            )}
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {restoreError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{restoreError}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* TAB 1: BACKUP & RESTORE */}
          {activeTab === 'backup' && (
            <div className="space-y-5">
              {/* Section A: Create Full Backup */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    1. Create Encrypted Workspace Backup (.rssbackup)
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Saves every sheet (Day Book, Sales, Purchases, Customers, Suppliers, Staff, Salary, Staff Loans, Banks, Cheques, Expenses, Budgets &amp; History) for this company only.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeUsersInBackup}
                    onChange={(e) => setIncludeUsersInBackup(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Include staff directory metadata in exported snapshot</span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleDownloadLocalBackup}
                    className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors shadow-2xs whitespace-nowrap"
                  >
                    <HardDriveDownload className="w-4 h-4" />
                    <span>{isExporting ? 'Preparing Backup...' : 'Download Encrypted Backup (.rssbackup)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveCheckpointOnly}
                    className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <History className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Save Quick Checkpoint</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBackingUpDrive}
                    onClick={handleTriggerGoogleDriveBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{isBackingUpDrive ? 'Uploading...' : 'Backup to Google Drive'}</span>
                  </button>
                </div>

                {lastBackupLink && (
                  <div className="pt-2 flex items-center justify-between gap-2 text-[11px] border-t border-slate-200 dark:border-slate-700">
                    <span className="text-slate-600 dark:text-slate-400 truncate font-mono">
                      {lastBackupLink.fileName}
                    </span>
                    <a
                      href={lastBackupLink.downloadUrl}
                      download={lastBackupLink.fileName}
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Again</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Section A2: Personal Customer Google Drive Cloud Backup & Auto-Sync */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-emerald-600" />
                      <span>Customer Google Drive Cloud Backup &amp; Auto-Sync</span>
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Connect your own Google Drive to save password-encrypted, restorable .rssbackup files privately inside your Drive folder. No .xlsx backup is created.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={driveConfig.enabled}
                      onChange={(e) => {
                        const updated = { ...driveConfig, enabled: e.target.checked };
                        setDriveConfig(updated);
                        saveDriveSyncConfig(updated, tenantId);
                        setStatusMessage(
                          e.target.checked
                            ? 'Google Drive Auto-Sync enabled for this workspace.'
                            : 'Google Drive Auto-Sync paused.'
                        );
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Auto-Sync Frequency
                    </label>
                    <select
                      value={driveConfig.frequency}
                      disabled={!driveConfig.enabled}
                      onChange={(e) => {
                        const freq = e.target.value as GoogleDriveSyncConfig['frequency'];
                        const updated = { ...driveConfig, frequency: freq };
                        setDriveConfig(updated);
                        saveDriveSyncConfig(updated, tenantId);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md disabled:opacity-50"
                    >
                      <option value="every_change">Every Update / Change</option>
                      <option value="5min">Every 5 Minutes</option>
                      <option value="10min">Every 10 Minutes</option>
                      <option value="30min">Every 30 Minutes</option>
                      <option value="1h">Every 1 Hour</option>
                      <option value="12h">Every 12 Hours</option>
                      <option value="daily">Daily (End of Day)</option>
                      <option value="manual">Manual Trigger Only</option>
                    </select>
                  </div>

                  <div className="flex flex-col justify-end">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      Last Synced:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatIsoTime(driveConfig.lastSyncedAt)}
                      </strong>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      Status:{' '}
                      <strong
                        className={
                          driveConfig.lastSyncStatus === 'success'
                            ? 'text-emerald-600'
                            : driveConfig.lastSyncStatus === 'failed'
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }
                      >
                        {driveConfig.lastSyncStatus.toUpperCase()}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        isDriveConnected ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className="text-slate-600 dark:text-slate-400">
                      {isDriveConnected
                        ? `Connected${connectedEmailDisplay ? ` (${connectedEmailDisplay})` : ''}`
                        : 'Sign in with Google to save & restore backups in your Drive'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isConnectingGoogle}
                      onClick={() => {
                        setRestoreError(null);
                        setStatusMessage(null);
                        setIsConnectingGoogle(true);
                        signInWithGoogleDriveGIS(
                          (_token, email) => {
                            const updated: GoogleDriveSyncConfig = {
                              ...getDriveSyncConfig(tenantId),
                              enabled: true,
                              connectedEmail: email || driveConfig.connectedEmail,
                            };
                            setDriveConfig(updated);
                            saveDriveSyncConfig(updated, tenantId);
                            setIsDriveConnected(true);
                            setIsConnectingGoogle(false);
                            setStatusMessage(
                              `Google Drive connected${email ? ` as ${email}` : ''}! Ready to save & restore backups.`
                            );
                            void loadDriveFilesList();
                          },
                          (errMsg) => {
                            setIsConnectingGoogle(false);
                            setRestoreError(errMsg);
                          },
                          tenantId
                        );
                      }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 dark:border-slate-600 rounded-md transition-colors shadow-2xs disabled:opacity-60"
                    >
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        className="w-4 h-4 shrink-0"
                        aria-hidden="true"
                      >
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      </svg>
                      <span>
                        {isConnectingGoogle
                          ? 'Opening Google...'
                          : isDriveConnected
                          ? 'Switch Google Account'
                          : 'Connect Google Drive'}
                      </span>
                    </button>

                    {isDriveConnected && (
                      <button
                        type="button"
                        onClick={async () => {
                          await signOutGoogleDrive(tenantId);
                          setIsDriveConnected(false);
                          setDriveFiles([]);
                          setConfirmDeleteDriveFile(null);
                          const updated: GoogleDriveSyncConfig = {
                            ...driveConfig,
                            connectedEmail: undefined,
                          };
                          setDriveConfig(updated);
                          saveDriveSyncConfig(updated, tenantId);
                          setStatusMessage('Disconnected Google Drive account.');
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-md"
                      >
                        Disconnect
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBackingUpDrive}
                      onClick={handleTriggerGoogleDriveBackup}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-md transition-colors shadow-2xs"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>{isBackingUpDrive ? 'Backing up...' : 'Sync Now to Drive'}</span>
                    </button>
                  </div>
                </div>

                {/* Connected Customer Google Drive Backups List & 1-Click Cloud Restore */}
                {isDriveConnected && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Your Google Drive Backups ({driveFiles.length})
                      </span>
                      <button
                        type="button"
                        disabled={isLoadingDriveFiles}
                        onClick={() => void loadDriveFilesList()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${isLoadingDriveFiles ? 'animate-spin' : ''}`}
                        />
                        <span>{isLoadingDriveFiles ? 'Loading...' : 'Refresh List'}</span>
                      </button>
                    </div>

                    {/* Explicit Confirmation Dialog before deleting a Drive file */}
                    {confirmDeleteDriveFile && (
                      <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 space-y-2">
                        <div className="font-semibold text-rose-800 dark:text-rose-200 text-xs">
                          Delete &ldquo;{confirmDeleteDriveFile.name}&rdquo; permanently from your Google Drive?
                        </div>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300">
                          This action removes this backup file from your Google Drive and cannot be undone.
                        </p>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDriveFile(null)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 rounded"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={driveBusyFileId === confirmDeleteDriveFile.id}
                            onClick={handleConfirmDeleteDriveFile}
                            className="px-3 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded"
                          >
                            {driveBusyFileId === confirmDeleteDriveFile.id
                              ? 'Deleting...'
                              : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {driveFiles.length === 0 ? (
                      <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 text-center">
                        {isLoadingDriveFiles
                          ? 'Checking your Google Drive backups...'
                          : 'No Drive backup files yet. Click "Sync Now to Drive" above to save your first cloud backup.'}
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                        {driveFiles.map((file) => {
                          const isEncryptedBackup = file.backupKind === 'encrypted-rssbackup';
                          const isBusy = driveBusyFileId === file.id;
                          return (
                            <div
                              key={file.id}
                              className="p-2 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {isEncryptedBackup ? (
                                  <FileJson className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate text-[11px]">
                                    {file.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-mono truncate">
                                    {formatIsoTime(file.modifiedTime)}
                                    {formatFileSize(file.size) ? ` · ${formatFileSize(file.size)}` : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {isEncryptedBackup && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handlePreviewDriveBackupRestore(file)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-800 rounded disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>{isBusy ? 'Loading...' : 'Restore'}</span>
                                  </button>
                                )}
                                {file.webViewLink && (
                                  <a
                                    href={file.webViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 text-slate-400 hover:text-blue-600 rounded"
                                    title="View in Google Drive"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteDriveFile(file)}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded disabled:opacity-50"
                                  title="Delete backup from Google Drive"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section B: Restore from Backup File */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      2. Restore Data from Encrypted Backup File (.rssbackup)
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Inspect any saved backup file (from device or Google Drive) before restoring. A safety snapshot is saved first.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".rssbackup,application/octet-stream"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Select Encrypted Backup File (.rssbackup)</span>
                  </button>
                </div>

                {/* Live Preview before confirming Restore */}
                {pendingRestore && (
                  <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                          Ready to Restore: {pendingRestore.summary.companyName}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                          Source: {pendingRestore.fileName} · Saved:{' '}
                          {formatIsoTime(pendingRestore.summary.createdAt)} · By:{' '}
                          {pendingRestore.summary.createdBy}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                        v{pendingRestore.summary.appVersion}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-[11px] font-mono">
                      <div className="p-1.5 bg-white dark:bg-slate-900 rounded border border-amber-200/70 dark:border-amber-900">
                        <span className="text-slate-400 block font-sans text-[10px]">Day Book</span>
                        <span className="font-bold">{pendingRestore.summary.counts.dayBook}</span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-900 rounded border border-amber-200/70 dark:border-amber-900">
                        <span className="text-slate-400 block font-sans text-[10px]">Sales</span>
                        <span className="font-bold">{pendingRestore.summary.counts.sales}</span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-900 rounded border border-amber-200/70 dark:border-amber-900">
                        <span className="text-slate-400 block font-sans text-[10px]">Purchases</span>
                        <span className="font-bold">{pendingRestore.summary.counts.purchases}</span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-900 rounded border border-amber-200/70 dark:border-amber-900">
                        <span className="text-slate-400 block font-sans text-[10px]">Staff / Loans</span>
                        <span className="font-bold">
                          {pendingRestore.summary.counts.staffList} /{' '}
                          {pendingRestore.summary.counts.staffLoans}
                        </span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-900 rounded border border-amber-200/70 dark:border-amber-900">
                        <span className="text-slate-400 block font-sans text-[10px]">History</span>
                        <span className="font-bold">{pendingRestore.summary.counts.history}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPendingRestore(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 rounded-md"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmFileRestore}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shadow-2xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Confirm &amp; Restore Backup</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Section C: Local Recovery Checkpoints */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    3. Local Workspace Recovery Points ({recoveryPoints.length}/5)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Instant 1-click rollback for this workspace
                  </span>
                </div>

                {recoveryPoints.length === 0 ? (
                  <p className="text-slate-400 text-xs py-2">
                    No local snapshots yet. Click &ldquo;Download Full Backup&rdquo; or &ldquo;Save Quick Checkpoint&rdquo; to create your first recovery point.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recoveryPoints.map((pt) => (
                      <div
                        key={pt.id}
                        className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs">
                            {pt.label}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {formatIsoTime(pt.createdAt)} · DayBook: {pt.summary.counts.dayBook} ·
                            Sales: {pt.summary.counts.sales} · StaffLoans:{' '}
                            {pt.summary.counts.staffLoans}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {confirmPointId === pt.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRestoreRecoveryPoint(pt)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded"
                              >
                                Confirm Restore
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmPointId(null)}
                                className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmPointId(pt.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 rounded"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecoveryPoint(pt.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                title="Delete local snapshot"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SOFTWARE AUTO-UPDATE */}
          {activeTab === 'update' && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        RSS Account Ledger v{updateState.currentVersion}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold">
                        {updateState.mode === 'desktop-electron'
                          ? 'Desktop Auto-Updater'
                          : 'Seamless Web / Local Auto-Update'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {updateState.message}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Last checked: {formatIsoTime(updateState.lastCheckedAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                    onClick={onCheckForUpdates}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        updateState.status === 'checking' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {updateState.status === 'checking'
                        ? 'Checking...'
                        : 'Check for Updates'}
                    </span>
                  </button>
                </div>

                {updateState.status === 'downloading' && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-600 dark:text-slate-300">
                        Downloading new version in background...
                      </span>
                      <span className="font-bold text-emerald-600">
                        {Math.round(updateState.progressPercent || 0)}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.round(updateState.progressPercent || 0))}%` }}
                      />
                    </div>
                  </div>
                )}

                {hasRealUpdateAvailable(updateState) && (
                  <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700 space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        New Version v{updateState.latestVersion} Available — Zero Reinstall Required
                      </span>
                    </div>
                    {updateState.releaseNotes && (
                      <p className="text-slate-700 dark:text-slate-300 text-xs">
                        {updateState.releaseNotes}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {updateState.status === 'available' ? (
                        <button
                          type="button"
                          onClick={onDownloadUpdate}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Update in Background</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onInstallUpdateNow}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Update &amp; Restart Now (Keep All Data)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={updateState.autoCheckEnabled}
                    onChange={(e) => onToggleAutoCheck(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                      Automatically check &amp; prepare new versions on startup
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                      Updates download quietly in the background and install in-place without uninstalling or reinstalling RSS Account Ledger.
                    </span>
                  </div>
                </label>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      100% Data-Safe In-Place Upgrades:
                    </strong>{' '}
                    Before applying any update, RSS Account Ledger automatically saves a local safety snapshot. All Day Book rows, Staff Loans, Salary Sheets, Invoices, User Accounts, and Activity History stay completely untouched.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
