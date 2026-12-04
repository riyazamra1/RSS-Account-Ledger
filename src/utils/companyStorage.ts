import { getAuthToken, saveUsers, UserAccount } from './authStore';

const TENANT_STORAGE_PREFIX = 'rss_core_tenant_';
const LEGACY_SHARED_PREFIX = 'rss_company_ledger_';
const LEGACY_V2_PREFIX = 'rss_account_ledger_v2_';
const LEGACY_CLAIMED_KEY = 'rss_core_legacy_claimed_v1';

const LEDGER_KEYS = [
  'company',
  'daybook',
  'sales',
  'purchases',
  'customers',
  'suppliers',
  'banks',
  'salary',
  'staff_loans',
  'loans',
  'cheques',
  'expenses',
  'staffList',
  'history',
  'budgets',
  'currency_v2',
  'sheet_order',
] as const;

export function getTenantStorageKey(tenantId: string, key: string): string {
  return `${TENANT_STORAGE_PREFIX}${tenantId}_${key}`;
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function loadTenantLocalStorage<T>(tenantId: string, key: string, fallback: T): T {
  try {
    if (!tenantId) return fallback;
    const raw = localStorage.getItem(getTenantStorageKey(tenantId, key));
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      if (typeof fallback === 'string') {
        return raw as unknown as T;
      }
      return fallback;
    }
  } catch {
    return fallback;
  }
}

export function saveTenantLocalStorage(tenantId: string, key: string, value: unknown): void {
  try {
    if (!tenantId) return;
    localStorage.setItem(getTenantStorageKey(tenantId, key), JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function clearTenantLocalStorage(tenantId: string): void {
  try {
    if (!tenantId) return;
    LEDGER_KEYS.forEach((suffix) => {
      localStorage.removeItem(getTenantStorageKey(tenantId, suffix));
    });
  } catch {
    // ignore storage errors
  }
}

/**
 * Checks whether unclaimed pre-isolation browser ledger data exists so a first-time user
 * migrating from the earlier preview can optionally import it once into their workspace.
 */
export function hasUnclaimedLegacyLedgerData(): boolean {
  try {
    if (localStorage.getItem(LEGACY_CLAIMED_KEY) === 'true') return false;
    const checkArrays = ['daybook', 'sales', 'purchases', 'customers', 'suppliers', 'cheques', 'expenses'];
    for (const k of checkArrays) {
      const parsed =
        safeParseJson<unknown>(localStorage.getItem(`${LEGACY_SHARED_PREFIX}${k}`)) ||
        safeParseJson<unknown>(localStorage.getItem(`${LEGACY_V2_PREFIX}${k}`));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function consumeLegacyLedgerSnapshot(): Record<string, unknown> | null {
  try {
    if (!hasUnclaimedLegacyLedgerData()) return null;
    const snapshot: Record<string, unknown> = {};
    for (const k of LEDGER_KEYS) {
      const raw =
        localStorage.getItem(`${LEGACY_SHARED_PREFIX}${k}`) ??
        localStorage.getItem(`${LEGACY_V2_PREFIX}${k}`);
      if (raw !== null) {
        const parsed = safeParseJson<unknown>(raw);
        snapshot[k] = parsed !== null ? parsed : raw;
      }
    }
    localStorage.setItem(LEGACY_CLAIMED_KEY, 'true');
    return snapshot;
  } catch {
    return null;
  }
}

function reportCloudSyncFailure(message: string): void {
  console.error('[RSS Account Ledger] Cloud database sync failed:', message);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rss-ledger-cloud-sync-error', { detail: message }));
  }
}

const PENDING_CLOUD_WRITES_PREFIX = 'rss_core_pending_cloud_writes_';

function readPendingCloudWrites(tenantId: string): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(PENDING_CLOUD_WRITES_PREFIX + tenantId) || '{}');
  } catch {
    return {};
  }
}

function writePendingCloudWrites(tenantId: string, writes: Record<string, unknown>): void {
  try {
    const key = PENDING_CLOUD_WRITES_PREFIX + tenantId;
    if (Object.keys(writes).length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(writes));
  } catch {
    reportCloudSyncFailure('Unable to store pending cloud changes in this browser. Export a backup to protect your data.');
  }
}

let flushingTenantId: string | null = null;

export async function flushPendingRssCoreWorkspaceWrites(tenantId: string): Promise<boolean> {
  const token = getAuthToken();
  if (!token || !tenantId || flushingTenantId === tenantId) return false;
  flushingTenantId = tenantId;
  try {
    const pending = readPendingCloudWrites(tenantId);
    for (const [key, value] of Object.entries(pending)) {
      try {
        const res = await fetch(`/accounts/ledger/api/rss-core/workspace/key/${encodeURIComponent(key)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ value }),
        });
        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          reportCloudSyncFailure(`Cloud retry failed for ${key} (HTTP ${res.status}). ${detail.slice(0, 180)}`);
          return false;
        }
        delete pending[key];
        writePendingCloudWrites(tenantId, pending);
      } catch {
        reportCloudSyncFailure(`Cloud database is still unreachable while retrying ${key}. Changes remain queued on this device.`);
        return false;
      }
    }
    return true;
  } finally {
    flushingTenantId = null;
  }
}

export interface RssCoreWorkspaceResponse {
  tenantId: string;
  updatedAt: string;
  data: Record<string, unknown> | null;
  users: UserAccount[];
}

export async function fetchRssCoreWorkspace(
  tenantId: string
): Promise<RssCoreWorkspaceResponse | null> {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch('/accounts/ledger/api/rss-core/workspace', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      reportCloudSyncFailure(
        res.status === 401
          ? 'Your session expired. Please sign in again to sync with the cloud database.'
          : `Cloud database could not load your workspace (HTTP ${res.status}). ${detail.slice(0, 180)}`
      );
      return null;
    }
    const payload = (await res.json()) as RssCoreWorkspaceResponse;
    if (payload && payload.tenantId === tenantId && Object.prototype.hasOwnProperty.call(payload, 'data')) {
      if (Array.isArray(payload.users)) {
        saveUsers(payload.users);
      }
      if (payload.data) {
        for (const [k, v] of Object.entries(payload.data)) {
          saveTenantLocalStorage(tenantId, k, v);
        }
      }
      return payload;
    }
  } catch (error) {
    reportCloudSyncFailure('Could not reach the cloud database. Your local browser copy is still available.');
  }
  return null;
}

export async function initializeRssCoreWorkspaceSnapshot(
  tenantId: string,
  data: Record<string, unknown>
): Promise<void> {
  const token = getAuthToken();
  if (!token) return;
  const res = await fetch('/accounts/ledger/api/rss-core/workspace/initialize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ data }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    const message = 'Cloud database initialization failed (HTTP ' + res.status + '). ' + detail.slice(0, 180);
    reportCloudSyncFailure(message);
    throw new Error(message);
  }
}

export async function saveRssCoreWorkspaceSnapshot(
  tenantId: string,
  data: Record<string, unknown>
): Promise<void> {
  for (const [key, value] of Object.entries(data)) {
    saveTenantLocalStorage(tenantId, key, value);
  }
  const pending = readPendingCloudWrites(tenantId);
  Object.assign(pending, data);
  writePendingCloudWrites(tenantId, pending);
  await flushPendingRssCoreWorkspaceWrites(tenantId);
}

export async function saveRssCoreWorkspaceKey(
  tenantId: string,
  key: string,
  value: unknown
): Promise<void> {
  saveTenantLocalStorage(tenantId, key, value);
  const pending = readPendingCloudWrites(tenantId);
  pending[key] = value;
  writePendingCloudWrites(tenantId, pending);
  await flushPendingRssCoreWorkspaceWrites(tenantId);
}

export async function resetRssCoreWorkspaceData(tenantId: string): Promise<void> {
  const token = getAuthToken();
  if (!token) {
    reportCloudSyncFailure('Sign in is required before resetting cloud workspace data.');
    return;
  }
  try {
    const res = await fetch('/accounts/ledger/api/rss-core/workspace/reset', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      reportCloudSyncFailure(`Cloud workspace reset failed (HTTP ${res.status}). ${detail.slice(0, 180)}`);
      return;
    }
    clearTenantLocalStorage(tenantId);
    try {
      localStorage.removeItem(PENDING_CLOUD_WRITES_PREFIX + tenantId);
    } catch {
      // ignore local cleanup errors after successful cloud reset
    }
  } catch {
    reportCloudSyncFailure('Cloud workspace reset could not reach the database. Local data was retained.');
  }
}
