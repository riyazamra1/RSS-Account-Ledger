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


function readPendingWorkspaceKeys(tenantId: string): string[] {
  try {
    const raw = localStorage.getItem(`${TENANT_STORAGE_PREFIX}${tenantId}__pending_sync`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [];
  } catch {
    return [];
  }
}

function markWorkspaceKeyPending(tenantId: string, key: string): void {
  try {
    const keys = new Set(readPendingWorkspaceKeys(tenantId));
    keys.add(key);
    localStorage.setItem(`${TENANT_STORAGE_PREFIX}${tenantId}__pending_sync`, JSON.stringify([...keys]));
  } catch {
    // The cloud write still proceeds if the browser recovery marker cannot be stored.
  }
}

export function clearPendingWorkspaceKey(tenantId: string, key: string): void {
  try {
    const keys = readPendingWorkspaceKeys(tenantId).filter((item) => item !== key);
    const storageKey = `${TENANT_STORAGE_PREFIX}${tenantId}__pending_sync`;
    if (keys.length > 0) localStorage.setItem(storageKey, JSON.stringify(keys));
    else localStorage.removeItem(storageKey);
  } catch {
    // Keep the marker if browser storage is unavailable; retry on next login.
  }
}

export function getTenantPendingWorkspaceKeys(tenantId: string): string[] {
  return readPendingWorkspaceKeys(tenantId);
}

export async function syncTenantPendingWorkspaceKeys(
  tenantId: string,
  cachedData: Record<string, unknown>
): Promise<void> {
  const pendingKeys = readPendingWorkspaceKeys(tenantId);
  for (const key of pendingKeys) {
    if (!Object.prototype.hasOwnProperty.call(cachedData, key)) continue;
    await saveRssCoreWorkspaceKey(tenantId, key, cachedData[key]);
  }
}

/** Flush every locally queued workspace change before an explicit logout. */
export async function flushTenantPendingWorkspaceKeys(tenantId: string): Promise<void> {
  const pendingKeys = readPendingWorkspaceKeys(tenantId);
  for (const key of pendingKeys) {
    const value = loadTenantLocalStorage<unknown>(tenantId, key, undefined);
    if (value === undefined) continue;
    await saveRssCoreWorkspaceKey(tenantId, key, value);
  }
}

export function clearTenantLocalStorage(tenantId: string): void {
  try {
    if (!tenantId) return;
    LEDGER_KEYS.forEach((suffix) => {
      localStorage.removeItem(getTenantStorageKey(tenantId, suffix));
    });
    localStorage.removeItem(getTenantStorageKey(tenantId, '__pending_sync'));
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
    const checkArrays = ['daybook', 'sales', 'purchases', 'customers', 'suppliers', 'banks', 'salary', 'staff_loans', 'loans', 'cheques', 'expenses', 'staffList', 'history'];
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

export interface RssCoreWorkspaceResponse {
  tenantId: string;
  updatedAt: string;
  data: Record<string, unknown> | null;
  users: UserAccount[];
}

export async function fetchRssCoreWorkspace(
  tenantId: string
): Promise<RssCoreWorkspaceResponse> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Your sign-in session is missing. The cloud workspace was not loaded or changed.');
  }
  try {
    const res = await fetch('/accounts/ledger/api/rss-core/workspace', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Cloud workspace could not be loaded (HTTP ${res.status}). Your saved data has not been changed.`);
    }
    const payload = (await res.json()) as RssCoreWorkspaceResponse;
    if (!payload || payload.tenantId !== tenantId || !Object.prototype.hasOwnProperty.call(payload, 'data')) {
      throw new Error('The cloud workspace identity does not match this login. Your saved data has not been changed.');
    }
    // The workspace endpoint may return an empty placeholder because staff
    // accounts are loaded from the dedicated staff endpoint. Preserve the last
    // known staff cache instead of replacing it with an empty array.
    if (Array.isArray(payload.users) && payload.users.length > 0) {
      saveUsers(payload.users);
    }
    // Do not write cloud data over the browser's recovery copy inside this
    // read helper. Login/polling callers compare and hydrate first; state writes
    // then update the cache only after their data has been accepted.
    return payload;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Cloud workspace could not be reached. Your saved data has not been changed.');
  }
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
  if (!res.ok) throw new Error('Cloud database initialization failed (' + res.status + ').');
}

export async function saveRssCoreWorkspaceSnapshot(
  tenantId: string,
  data: Record<string, unknown>
): Promise<void> {
  // Cache locally and mark every key dirty before the cloud write. A failed
  // restore remains queued for replay at the next successful sign-in.
  for (const [k, v] of Object.entries(data)) {
    saveTenantLocalStorage(tenantId, k, v);
    markWorkspaceKeyPending(tenantId, k);
  }
  const token = getAuthToken();
  if (!token) throw new Error('Your sign-in session is missing. Backup restore is saved locally but not confirmed in the cloud.');
  const res = await fetch('/accounts/ledger/api/rss-core/workspace', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ data }),
  });
  if (!res.ok) throw new Error(`Cloud save failed (HTTP ${res.status}). Your local recovery copy remains available.`);
  const result = await res.json() as { ok?: boolean; verified?: boolean };
  if (!result.ok || !result.verified) throw new Error('Neon did not verify the workspace save. Your local recovery copy remains available.');
  // Clear only keys that still match this snapshot; newer edits remain queued.
  for (const [key, value] of Object.entries(data)) {
    const latestLocalValue = loadTenantLocalStorage<unknown>(tenantId, key, undefined);
    if (JSON.stringify(latestLocalValue) === JSON.stringify(value)) clearPendingWorkspaceKey(tenantId, key);
  }
}

// Serialize writes per tenant/category so rapid changes to one category cannot
// complete out of order and replace a newer value with an older one.
const workspaceKeySaveQueues = new Map<string, Promise<void>>();

export async function saveRssCoreWorkspaceKey(
  tenantId: string,
  key: string,
  value: unknown
): Promise<void> {
  // Mark the local copy dirty before contacting Neon. If refresh interrupts the
  // request, the next login replays this key instead of accepting stale cloud data.
  saveTenantLocalStorage(tenantId, key, value);
  markWorkspaceKeyPending(tenantId, key);
  const token = getAuthToken();
  if (!token) {
    throw new Error('Your sign-in session is missing. This change is stored on this device only.');
  }

  const queueKey = `${tenantId}::${key}`;
  const previous = workspaceKeySaveQueues.get(queueKey) || Promise.resolve();
  const next = previous.catch(() => undefined).then(async () => {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const res = await fetch(`/accounts/ledger/api/rss-core/workspace/key/${encodeURIComponent(key)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ value }),
        });
        const result = await res.json().catch(() => ({})) as { ok?: boolean; verified?: boolean; error?: string; diagnosticCode?: string; diagnostic?: string };
        if (!res.ok || !result.ok || !result.verified) {
          throw new Error([result.error || `Neon save for ${key} was not verified (HTTP ${res.status}).`, result.diagnosticCode, result.diagnostic].filter(Boolean).join(' — '));
        }
        const latestLocalValue = loadTenantLocalStorage<unknown>(tenantId, key, undefined);
        if (JSON.stringify(latestLocalValue) === JSON.stringify(value)) clearPendingWorkspaceKey(tenantId, key);
        return;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
      }
    }
    const message = lastError?.message || `Neon save failed for ${key}.`;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rss-ledger-cloud-save-error', { detail: { key, message } }));
    }
    throw new Error(`${message} Local recovery copy is queued for retry.`);
  });
  workspaceKeySaveQueues.set(queueKey, next);
  void next.finally(() => {
    if (workspaceKeySaveQueues.get(queueKey) === next) workspaceKeySaveQueues.delete(queueKey);
  }).catch(() => undefined);
  return next;
}

export async function resetRssCoreWorkspaceData(tenantId: string): Promise<void> {
  clearTenantLocalStorage(tenantId);
  const token = getAuthToken();
  if (!token) return;
  try {
    await fetch('/accounts/ledger/api/rss-core/workspace/reset', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // ignore
  }
}


// Sheet navigation is a per-user preference, not shared company ledger data.
// Serialize writes so rapid drag/drop operations cannot arrive out of order.
let sheetOrderSaveQueue: Promise<void> = Promise.resolve();

export async function fetchRssCoreUserSheetOrder(tenantId: string, userId: string): Promise<string[] | null> {
  const token = getAuthToken();
  if (!token) throw new Error('Your sign-in session is missing.');
  const response = await fetch('/accounts/ledger/api/rss-core/user-preferences/sheet-order', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Unable to load your saved sheet order (HTTP ${response.status}).`);
  const result = await response.json() as { value?: unknown };
  const value = Array.isArray(result.value) ? result.value.filter((item): item is string => typeof item === 'string') : null;
  if (value) saveTenantLocalStorage(tenantId, `user_sheet_order_${userId}`, value);
  return value;
}

export function saveRssCoreUserSheetOrder(tenantId: string, userId: string, order: string[]): Promise<void> {
  const safeOrder = [...order];
  const token = getAuthToken();
  saveTenantLocalStorage(tenantId, `user_sheet_order_${userId}`, safeOrder);
  sheetOrderSaveQueue = sheetOrderSaveQueue.catch(() => undefined).then(async () => {
    if (!token) throw new Error('Your sign-in session is missing. Sheet order is saved on this device only.');
    const response = await fetch('/accounts/ledger/api/rss-core/user-preferences/sheet-order', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ value: safeOrder }),
    });
    if (!response.ok) throw new Error(`Your sheet order was not saved to Neon (HTTP ${response.status}).`);
    const result = await response.json() as { ok?: boolean };
    if (!result.ok) throw new Error('Neon did not confirm your sheet order.');
  });
  return sheetOrderSaveQueue;
}
