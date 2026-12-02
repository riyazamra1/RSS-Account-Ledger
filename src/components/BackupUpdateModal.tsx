import React, { useState, useRef, useEffect } from 'react';
import {
  BackupSummary,
  LedgerBackupPayload,
  LocalRecoveryPoint,
  validateBackupFileText,
  exportBackupToFile,
  getLocalRecoveryPoints,
  saveLocalRecoveryPoint,
  deleteLocalRecoveryPoint,
} from '../utils/backupRestore';
import {
  getDriveSyncConfig,
  saveDriveSyncConfig,
  GoogleDriveSyncConfig,
  requestGoogleDriveToken,
} from '../utils/googleDriveBackup';
import { AppUpdateState } from '../utils/appUpdater';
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
} from 'lucide-react';

interface BackupUpdateModalProps {
  isOpen: boolean;
  initialTab?: 'backup' | 'update';
  onClose: () => void;
  buildCurrentBackup: (includeUsers: boolean) => LedgerBackupPayload;
  onRestoreBackup: (
    payload: LedgerBackupPayload,
    options: { restoreUsers: boolean; sourceLabel: string }
  ) => void;
  onGoogleDriveBackup: () => void;
  updateState: AppUpdateState;
  onCheckForUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdateNow: () => void;
  onToggleAutoCheck: (enabled: boolean) => void;
  onBackupDownloaded?: (fileName: string) => void;
}

export const BackupUpdateModal: React.FC<BackupUpdateModalProps> = ({
  isOpen,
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
  const [includeUsersInBackup, setIncludeUsersInBackup] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [lastBackupLink, setLastBackupLink] = useState<{
    fileName: string;
    downloadUrl: string;
  } | null>(null);

  const [driveConfig, setDriveConfig] = useState<GoogleDriveSyncConfig>(() => getDriveSyncConfig());
  const [isEditingToken, setIsEditingToken] = useState(false);
  const [tokenInputValue, setTokenInputValue] = useState('');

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

  // Local recovery points
  const [recoveryPoints, setRecoveryPoints] = useState<LocalRecoveryPoint[]>([]);
  const [confirmPointId, setConfirmPointId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setRecoveryPoints(getLocalRecoveryPoints());
      setRestoreError(null);
      setStatusMessage(null);
      setPendingRestore(null);
      setConfirmPointId(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleDownloadLocalBackup = async () => {
    setIsExporting(true);
    setRestoreError(null);
    setStatusMessage(null);
    try {
      const payload = buildCurrentBackup(includeUsersInBackup);
      // Also save a local quick recovery checkpoint
      const updatedPoints = saveLocalRecoveryPoint('Manual Full Backup', payload);
      setRecoveryPoints(updatedPoints);

      const result = await exportBackupToFile(payload);
      setLastBackupLink({
        fileName: result.fileName,
        downloadUrl: result.downloadUrl,
      });
      setStatusMessage(`Backup created and saved as ${result.fileName}.`);
      onBackupDownloaded?.(result.fileName);
    } catch {
      setRestoreError('Failed to create backup file. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveCheckpointOnly = () => {
    const payload = buildCurrentBackup(true);
    const updatedPoints = saveLocalRecoveryPoint('Quick Local Snapshot', payload);
    setRecoveryPoints(updatedPoints);
    setStatusMessage('Quick recovery checkpoint saved locally.');
    setRestoreError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    setStatusMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = validateBackupFileText(text, file.size);
      if (!result.valid) {
        setPendingRestore(null);
        setRestoreError(result.error);
        return;
      }
      setPendingRestore({
        fileName: file.name,
        payload: result.payload,
        summary: result.summary,
      });
      setRestoreUsersFlag(false);
    };
    reader.onerror = () => {
      setRestoreError('Unable to read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmFileRestore = () => {
    if (!pendingRestore) return;
    // Automatically save a pre-restore safety snapshot before overwriting
    const safetySnapshot = buildCurrentBackup(true);
    const nextPoints = saveLocalRecoveryPoint('Pre-Restore Safety Snapshot', safetySnapshot);
    setRecoveryPoints(nextPoints);

    onRestoreBackup(pendingRestore.payload, {
      restoreUsers: restoreUsersFlag && pendingRestore.summary.includesUsers,
      sourceLabel: pendingRestore.fileName,
    });

    setStatusMessage(
      `Restored ledger data from "${pendingRestore.fileName}". A pre-restore safety snapshot was saved automatically.`
    );
    setPendingRestore(null);
  };

  const handleRestoreRecoveryPoint = (point: LocalRecoveryPoint) => {
    const safetySnapshot = buildCurrentBackup(true);
    const nextPoints = saveLocalRecoveryPoint('Pre-Restore Safety Snapshot', safetySnapshot);
    setRecoveryPoints(nextPoints);

    onRestoreBackup(point.payload, {
      restoreUsers: false,
      sourceLabel: `Local Snapshot (${point.label})`,
    });
    setConfirmPointId(null);
    setStatusMessage(`Restored local recovery snapshot: "${point.label}".`);
  };

  const handleDeleteRecoveryPoint = (id: string) => {
    setRecoveryPoints(deleteLocalRecoveryPoint(id));
  };

  const formatIsoTime = (iso: string | null) => {
    if (!iso) return 'Never';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  const hasUpdateReady =
    updateState.status === 'available' ||
    updateState.status === 'downloading' ||
    updateState.status === 'downloaded';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <RSSLogo size={38} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Backup, Restore &amp; Software Auto-Update
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Safeguard your RSS Account Ledger data &amp; update in-place without reinstalling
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
            <span>Backup &amp; Restore</span>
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
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      1. Create Complete Ledger Backup (.json)
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Saves every sheet (Day Book, Sales, Purchases, Staff Salary, Staff Loans, Loans, Cheques, Expenses, Budgets, Company Profile &amp; Activity History) into one portable file.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeUsersInBackup}
                    onChange={(e) => setIncludeUsersInBackup(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Include offline user profiles &amp; encrypted password hashes</span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleDownloadLocalBackup}
                    className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors shadow-2xs whitespace-nowrap"
                  >
                    <HardDriveDownload className="w-4 h-4" />
                    <span>{isExporting ? 'Preparing Backup...' : 'Download Full Backup (.json)'}</span>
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
                    onClick={onGoogleDriveBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Backup to Google Drive</span>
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

              {/* Section A2: Google Drive Auto-Sync Settings */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-emerald-600" />
                      <span>Google Drive Auto-Sync &amp; Save</span>
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Automatically sync your daily accounting backups to Google Drive.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={driveConfig.enabled}
                      onChange={(e) => {
                        const updated = { ...driveConfig, enabled: e.target.checked };
                        setDriveConfig(updated);
                        saveDriveSyncConfig(updated);
                        setStatusMessage(
                          e.target.checked
                            ? 'Google Drive Auto-Sync enabled.'
                            : 'Google Drive Auto-Sync disabled.'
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
                        const freq = e.target.value as any;
                        const updated = { ...driveConfig, frequency: freq };
                        setDriveConfig(updated);
                        saveDriveSyncConfig(updated);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md disabled:opacity-50"
                    >
                      <option value="every_change">Every Update / Change</option>
                      <option value="5min">Every 5 Minutes</option>
                      <option value="10min">Every 10 Minutes</option>
                      <option value="30min">Every 30 Minutes</option>
                      <option value="1h">Every 1 Hour</option>
                      <option value="daily">Daily (End of Day)</option>
                      <option value="12h">Every 12 Hours</option>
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

                {isEditingToken ? (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg space-y-3 mt-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Google Cloud OAuth Client ID (Optional):
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 123456789-abc.apps.googleusercontent.com"
                        value={driveConfig.clientId || ''}
                        onChange={(e) => {
                          const updated = { ...driveConfig, clientId: e.target.value.trim() };
                          setDriveConfig(updated);
                          saveDriveSyncConfig(updated);
                        }}
                        className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Instant Google Sign-In
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const cid = driveConfig.clientId || '876600270674-apps.googleusercontent.com';
                          requestGoogleDriveToken(
                            cid,
                            (token) => {
                              const updated = { ...driveConfig, accessToken: token };
                              setDriveConfig(updated);
                              saveDriveSyncConfig(updated);
                              setStatusMessage('Successfully signed in with Google! Google Drive connected.');
                              setIsEditingToken(false);
                              setRestoreError(null);
                            },
                            (errMsg) => {
                              setRestoreError(`Google Sign-In: ${errMsg}. Please ensure your Google Cloud Client ID is configured.`);
                            }
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-2xs transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Sign in with Google (1-Click)</span>
                      </button>
                    </div>

                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Or enter Google OAuth Access Token manually (leave blank for local archive mode):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        placeholder="ya29.a0..."
                        value={tokenInputValue}
                        onChange={(e) => setTokenInputValue(e.target.value)}
                        className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = { ...driveConfig, accessToken: tokenInputValue.trim() || undefined };
                          setDriveConfig(updated);
                          saveDriveSyncConfig(updated);
                          setStatusMessage(
                            tokenInputValue.trim()
                              ? 'Google Drive Access Token connected successfully.'
                              : 'Switched to local backup archive mode.'
                          );
                          setIsEditingToken(false);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingToken(false)}
                        className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-700 rounded"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={`inline-block w-2 h-2 rounded-full ${
                          driveConfig.accessToken ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="text-slate-600 dark:text-slate-400">
                        {driveConfig.accessToken
                          ? 'Google Drive Account Connected'
                          : 'Using Offline / Local Archive Mode (Token Optional)'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingToken(true);
                          setTokenInputValue(driveConfig.accessToken || '');
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded"
                      >
                        {driveConfig.accessToken ? 'Change Drive Token' : 'Connect Drive Token'}
                      </button>

                      <button
                        type="button"
                        onClick={onGoogleDriveBackup}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors shadow-2xs"
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        <span>Sync Now to Drive</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Section B: Restore from Backup File */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      2. Restore Data from Backup File (.json)
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Inspect any saved backup file before restoring. A pre-restore safety snapshot is automatically saved first.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Select Backup File (.json)</span>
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
                          File: {pendingRestore.fileName} · Saved:{' '}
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

                    {pendingRestore.summary.includesUsers && (
                      <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={restoreUsersFlag}
                          onChange={(e) => setRestoreUsersFlag(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>
                          Also restore {pendingRestore.summary.counts.users} user login account(s) from this backup
                        </span>
                      </label>
                    )}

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
                    3. Local Recovery Points ({recoveryPoints.length}/5)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Instant 1-click rollback on this device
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

                {/* Download Progress Bar */}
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

                {/* Update Available / Ready Action Box */}
                {(updateState.status === 'available' || updateState.status === 'downloaded') && (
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

              {/* Auto-Update Preferences & Data Safety Guarantee */}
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
