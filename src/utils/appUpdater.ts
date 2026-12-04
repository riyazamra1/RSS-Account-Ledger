import packageJson from '../../package.json';

export const APP_VERSION = packageJson.version || '2.0.0';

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
const DISMISSED_VERSION_KEY = 'rss_account_ledger_dismissed_update_version_v2';
const ATTEMPTED_UPDATE_KEY = 'rss_account_ledger_attempted_update_v2';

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

export function getDismissedUpdateVersion(): string | null {
  try {
    return localStorage.getItem(DISMISSED_VERSION_KEY);
  } catch {
    return null;
  }
}

export function dismissUpdateVersion(version: string | null | undefined): void {
  if (!version) return;
  try {
    localStorage.setItem(DISMISSED_VERSION_KEY, version);
  } catch {
    // ignore
  }
}

export function isUpdateVersionDismissed(version: string | null | undefined): boolean {
  if (!version) return false;
  const dismissed = getDismissedUpdateVersion();
  if (!dismissed) return false;
  return compareSemver(version, dismissed) <= 0;
}

function getAttemptedUpdateInfo(): { targetVersion: string; fromVersion: string } | null {
  try {
    const raw = localStorage.getItem(ATTEMPTED_UPDATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { targetVersion?: string; fromVersion?: string };
    if (parsed.targetVersion && parsed.fromVersion) {
      return { targetVersion: parsed.targetVersion, fromVersion: parsed.fromVersion };
    }
  } catch {
    // ignore
  }
  return null;
}

function recordAttemptedUpdate(targetVersion: string, fromVersion: string): void {
  try {
    localStorage.setItem(
      ATTEMPTED_UPDATE_KEY,
      JSON.stringify({ targetVersion, fromVersion, attemptedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

function clearAttemptedUpdate(): void {
  try {
    localStorage.removeItem(ATTEMPTED_UPDATE_KEY);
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

export function hasRealUpdateAvailable(state: AppUpdateState): boolean {
  if (state.status !== 'available' && state.status !== 'downloaded') return false;
  if (!state.latestVersion) return false;
  return compareSemver(state.latestVersion, state.currentVersion) > 0;
}

export async function checkForAppUpdate(
  currentVersion: string
): Promise<Partial<AppUpdateState>> {
  const checkedAt = new Date().toISOString();

  // If a previous reload actually succeeded and advanced the version, clear the loop guard.
  const attempted = getAttemptedUpdateInfo();
  if (attempted && compareSemver(currentVersion, attempted.targetVersion) >= 0) {
    clearAttemptedUpdate();
  }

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
        status: 'up-to-date',
        latestVersion: currentVersion,
        message: `Running RSS Account Ledger v${currentVersion} (offline).`,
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

    // In web mode, reloading the page can ONLY update to the version actually deployed on this server (`info.version`).
    // Ignore external feed versions that aren't deployed here so the banner never loops endlessly without updating.
    const deployedServerVersion = info.version || currentVersion;
    const isActuallyDeployedNewer = compareSemver(deployedServerVersion, currentVersion) > 0;

    // Guard against infinite reload loop if the browser/proxy is serving a cached bundle that didn't advance
    const previouslyFailedSameTarget =
      attempted &&
      attempted.targetVersion === deployedServerVersion &&
      attempted.fromVersion === currentVersion;

    if (isActuallyDeployedNewer && !previouslyFailedSameTarget) {
      return {
        status: 'downloaded',
        latestVersion: deployedServerVersion,
        releaseNotes:
          info.releaseNotes ||
          'New RSS Account Ledger release is ready. Apply now without losing any ledger data.',
        progressPercent: 100,
        message: `New version v${deployedServerVersion} is ready to apply in-place (no reinstall needed).`,
        lastCheckedAt: checkedAt,
      };
    }

    return {
      status: 'up-to-date',
      latestVersion: currentVersion,
      releaseNotes: info.releaseNotes,
      message: `RSS Account Ledger v${currentVersion} is up to date.`,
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

export async function applyUpdateInPlace(
  targetVersion?: string,
  fromVersion: string = APP_VERSION
): Promise<void> {
  // Desktop Electron: quit and install update silently in-place (preserves all local data)
  if (isElectronUpdaterAvailable() && window.rssUpdater) {
    await window.rssUpdater.installUpdate();
    return;
  }

  // Record attempted target version so if reload serves the same bundle, we don't loop the banner
  if (targetVersion && compareSemver(targetVersion, fromVersion) > 0) {
    recordAttemptedUpdate(targetVersion, fromVersion);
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
