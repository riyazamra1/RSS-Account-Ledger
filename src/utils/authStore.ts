export interface UserAccount {
  id: string;
  tenantId: string;
  email: string;
  username: string;
  fullName: string;
  businessName?: string;
  role: 'Admin' | 'Manager' | 'Accountant';
  isWorkspaceOwner?: boolean;
  profileImageUrl?: string;
  hasPassword?: boolean;
  hasSecurityQuestion?: boolean;
  securityQuestion?: string;
  hasRecoveryKey?: boolean;
  createdAt: string;
  passwordUpdatedAt?: string;
  emailVerified?: boolean;
}

export interface ForgotPasswordLookupResult {
  found: boolean;
  fullName?: string;
  maskedEmail?: string;
  hasSecurityQuestion?: boolean;
  securityQuestion?: string | null;
  hasRecoveryKey?: boolean;
}

/**
 * Keep the signed-in session in sessionStorage so a page refresh does not force
 * another login. sessionStorage is scoped to this browser tab and is cleared when
 * the tab/session ends. The app enforces a separate hidden-page timeout.
 */
const AUTH_SESSION_KEY = 'rss_account_ledger_auth_session_v1';
let inMemoryAuthToken: string | null = null;
let inMemoryCurrentUser: UserAccount | null = null;
let inMemoryTenantUsers: UserAccount[] = [];

try {
  const saved = sessionStorage.getItem(AUTH_SESSION_KEY);
  if (saved) {
    const parsed = JSON.parse(saved) as { token?: string; user?: UserAccount };
    if (parsed.token && parsed.user?.id && parsed.user?.tenantId) {
      inMemoryAuthToken = parsed.token;
      inMemoryCurrentUser = parsed.user;
    } else {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
  }
} catch {
  // Storage can be unavailable in restricted browser contexts.
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function getCurrentUser(): UserAccount | null {
  return inMemoryCurrentUser;
}

export function setCurrentUser(user: UserAccount | null, token?: string | null) {
  inMemoryCurrentUser = user;
  if (token !== undefined) {
    inMemoryAuthToken = token;
  } else if (!user) {
    inMemoryAuthToken = null;
  }
  try {
    if (user && inMemoryAuthToken) {
      sessionStorage.setItem(
        AUTH_SESSION_KEY,
        JSON.stringify({ user, token: inMemoryAuthToken })
      );
    } else {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Keep the in-memory session working if browser storage is unavailable.
  }
}

export function getStoredUsers(): UserAccount[] {
  return inMemoryTenantUsers;
}

export function saveUsers(users: UserAccount[]) {
  inMemoryTenantUsers = users;
}

export function logoutCurrentUser() {
  inMemoryAuthToken = null;
  inMemoryCurrentUser = null;
  inMemoryTenantUsers = [];
  try {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function hasPassword(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  return user.hasPassword !== false;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    return { error: text || `Request failed with status ${res.status}` } as T & { error?: string };
  }
}

export async function rssCoreRegister(payload: {
  fullName: string;
  businessName?: string;
  email: string;
  username: string;
  password: string;
  securityQuestion?: string;
  securityAnswer?: string;
}): Promise<{ user: UserAccount; token: string; recoveryKey: string; emailVerificationRequired?: boolean; message?: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ user: UserAccount; token: string; recoveryKey?: string; emailVerificationRequired?: boolean; message?: string }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Registration failed.');
  }
  if (data.token) {
    inMemoryAuthToken = data.token;
    inMemoryCurrentUser = data.user;
    inMemoryTenantUsers = [data.user];
  }
  return { user: data.user, token: data.token || '', recoveryKey: data.recoveryKey || '', emailVerificationRequired: data.emailVerificationRequired, message: data.message };
}

export async function rssCoreLogin(
  identifier: string,
  password: string
): Promise<{ user: UserAccount; token: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await parseJsonSafe<{ user: UserAccount; token: string }>(res);
  if (!res.ok || !data.user || !data.token) {
    throw new Error(data.error || 'Invalid email/username or password.');
  }
  inMemoryAuthToken = data.token;
  inMemoryCurrentUser = data.user;
  return { user: data.user, token: data.token };
}

export async function rssCoreLookupForgotPassword(
  identifier: string
): Promise<ForgotPasswordLookupResult> {
  const res = await fetch('/accounts/ledger/api/rss-core/forgot-password/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier }),
  });
  const data = await parseJsonSafe<ForgotPasswordLookupResult>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Account lookup failed.');
  }
  return data;
}

export async function rssCoreResetPassword(payload: {
  identifier: string;
  method: 'security_answer' | 'recovery_key';
  proof: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/forgot-password/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ ok: boolean; message: string }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Password reset failed.');
  }
  return data;
}

export async function rssCoreFetchStaffUsers(): Promise<UserAccount[]> {
  if (!inMemoryAuthToken) return [];
  const res = await fetch('/accounts/ledger/api/rss-core/staff', {
    headers: buildAuthHeaders(),
    cache: 'no-store',
  });
  const data = await parseJsonSafe<{ users: UserAccount[] }>(res);
  if (res.ok && Array.isArray(data.users)) {
    inMemoryTenantUsers = data.users;
    return data.users;
  }
  return inMemoryTenantUsers;
}

export async function rssCoreCreateStaffUser(payload: {
  fullName: string;
  email: string;
  username: string;
  role: 'Admin' | 'Manager' | 'Accountant';
  password: string;
  securityQuestion?: string;
  securityAnswer?: string;
}): Promise<{ user: UserAccount; recoveryKey: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/staff', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ user: UserAccount; recoveryKey: string }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to create staff user.');
  }
  inMemoryTenantUsers = [...inMemoryTenantUsers.filter((u) => u.id !== data.user.id), data.user];
  return { user: data.user, recoveryKey: data.recoveryKey };
}

export async function rssCoreUpdateStaffPassword(
  userId: string,
  payload: { currentPassword?: string; newPassword: string }
): Promise<UserAccount> {
  const res = await fetch(`/accounts/ledger/api/rss-core/staff/${encodeURIComponent(userId)}/password`, {
    method: 'PUT',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to update password.');
  }
  inMemoryTenantUsers = inMemoryTenantUsers.map((u) => (u.id === data.user.id ? data.user : u));
  if (inMemoryCurrentUser?.id === data.user.id) {
    inMemoryCurrentUser = data.user;
  }
  return data.user;
}

export async function rssCoreDeleteStaffUser(userId: string): Promise<void> {
  const res = await fetch(`/accounts/ledger/api/rss-core/staff/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonSafe<{ ok: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Failed to remove staff account.');
  }
  inMemoryTenantUsers = inMemoryTenantUsers.filter((u) => u.id !== userId);
}

export async function rssCoreUpdateProfile(payload: {
  fullName?: string;
  email?: string;
  profileImageUrl?: string | null;
  securityQuestion?: string;
  securityAnswer?: string;
  regenerateRecoveryKey?: boolean;
}): Promise<{ user: UserAccount; recoveryKey?: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/profile', {
    method: 'PUT',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ user: UserAccount; recoveryKey?: string }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to update profile.');
  }
  inMemoryCurrentUser = data.user;
  inMemoryTenantUsers = inMemoryTenantUsers.map((u) => (u.id === data.user.id ? data.user : u));
  return data;
}

export async function rssCoreVerifyEmail(code: string): Promise<UserAccount> {
  const res = await fetch('/accounts/ledger/api/rss-core/verify-email', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify({ code }),
  });
  const data = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Email verification failed.');
  }
  inMemoryCurrentUser = data.user;
  inMemoryTenantUsers = inMemoryTenantUsers.map((u) => (u.id === data.user.id ? data.user : u));
  return data.user;
}

export async function rssCoreFetchWelcomeEmail(): Promise<{
  email: string;
  fullName: string;
  emailVerified: boolean;
  welcomeEmailLog: string;
  verificationCode: string;
}> {
  const res = await fetch('/accounts/ledger/api/rss-core/welcome-email', {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonSafe<{
    email: string;
    fullName: string;
    emailVerified: boolean;
    welcomeEmailLog: string;
    verificationCode: string;
    error?: string;
  }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Failed to fetch welcome email inbox.');
  }
  return data as any;
}

export function formatUserAttribution(user: UserAccount | null): string {
  if (!user) return 'RSS Core Operator';
  return `${user.fullName} (@${user.username} · ${user.role})`;
}
