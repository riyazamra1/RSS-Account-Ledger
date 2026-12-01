export const APP_VERSION = '2.0.0';

export type UpdateStatusKind =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface AppUpdateState {
  status: UpdateStatusKind;
  currentVersion: string;
  latestVersion: string | null;
  releaseNotes?: string;
  progressPercent?: number;
  message: string;
  lastCheckedAt: string | null;
  mode: 'desktop-electron' | 'web-server';
  autoCheckEnabled: boolean;
}

interface ElectronUpdaterBridge {
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ ok: boolean; message?: string }>;
  downloadUpdate: () => Promise<{ ok: boolean; message?: string }>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (
    listener: (payload: {
      status: UpdateStatusKind;
      version?: string;
      releaseNotes?: string;
      percent?: number;
      message?: string;
    }) => void
  ) => () => void;
}

declare global {
  interface Window {
    rssUpdater?: ElectronUpdaterBridge;
  }
}

const AUTO_UPDATE_PREF_KEY = 'rss_account_ledger_auto_update_pref_v2';

export function getAutoCheckPreference(): boolean {
  try {
    const val = localStorage.getItem(AUTO_UPDATE_PREF_KEY);
    if (val === 'false') return false;
  } catch {
    // default true
  }
  return true;
}

export function setAutoCheckPreference(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_UPDATE_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function isElectronUpdaterAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.rssUpdater);
}

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const numA = cleanA[i] || 0;
    const numB = cleanB[i] || 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(
  currentVersion: string
): Promise<Partial<AppUpdateState>> {
  const checkedAt = new Date().toISOString();

  // 1. Desktop Electron mode (real in-place autoUpdater — no uninstall/reinstall)
  if (isElectronUpdaterAvailable() && window.rssUpdater) {
    try {
      const res = await window.rssUpdater.checkForUpdates();
      if (!res.ok) {
        return {
          status: 'up-to-date',
          latestVersion: currentVersion,
          message: res.message || `RSS Account Ledger v${currentVersion} is up to date.`,
          lastCheckedAt: checkedAt,
        };
      }
      return {
        status: 'checking',
        message: 'Checking desktop update server for new releases...',
        lastCheckedAt: checkedAt,
      };
    } catch {
      return {
        status: 'error',
        message: 'Could not reach desktop update server. Your local offline app remains fully usable.',
        lastCheckedAt: checkedAt,
      };
    }
  }

  // 2. Web / Local Server seamless in-place update check
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}api/version?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const info = (await res.json()) as {
      version?: string;
      latestVersion?: string;
      releaseNotes?: string;
      updateAvailable?: boolean;
      buildId?: string;
    };

    const serverVersion = info.latestVersion || info.version || currentVersion;
    const isNewer =
      Boolean(info.updateAvailable) || compareSemver(serverVersion, currentVersion) > 0;

    if (isNewer) {
      return {
        status: 'downloaded',
        latestVersion: serverVersion,
        releaseNotes:
          info.releaseNotes ||
          'New RSS Account Ledger release is ready. Apply now without losing any ledger data.',
        progressPercent: 100,
        message: `New version v${serverVersion} is ready to apply in-place (no reinstall needed).`,
        lastCheckedAt: checkedAt,
      };
    }

    return {
      status: 'up-to-date',
      latestVersion: serverVersion,
      releaseNotes: info.releaseNotes,
      message: `RSS Account Ledger v${currentVersion} is running the latest version.`,
      lastCheckedAt: checkedAt,
    };
  } catch {
    return {
      status: 'up-to-date',
      latestVersion: currentVersion,
      message: `Offline mode active — running RSS Account Ledger v${currentVersion}.`,
      lastCheckedAt: checkedAt,
    };
  }
}

export async function applyUpdateInPlace(): Promise<void> {
  // Desktop Electron: quit and install update silently in-place (preserves all local data)
  if (isElectronUpdaterAvailable() && window.rssUpdater) {
    await window.rssUpdater.installUpdate();
    return;
  }

  // Web / Local Server: clear browser caches & service workers (keeping localStorage intact!) and reload cleanly
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update()));
    }
  } catch {
    // ignore cache cleanup issues
  }
  window.location.reload();
}
