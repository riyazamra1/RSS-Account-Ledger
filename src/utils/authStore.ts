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

export interface CompanyLoginChoice {
  staffId: string;
  tenantId: string;
  businessName: string;
  role: 'Admin' | 'Manager' | 'Accountant';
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
 * Keep the authenticated session across browser refreshes and restarts.
 * The session is removed by explicit logout or when the server rejects its token.
 */
const AUTH_DEVICE_STORAGE_KEY = 'rss_account_ledger_device_id_v1';

export function getOrCreateLoginDeviceId(): string {
  try {
    const existing = localStorage.getItem(AUTH_DEVICE_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{20,128}$/.test(existing)) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const id = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(AUTH_DEVICE_STORAGE_KEY, id);
    return id;
  } catch {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  }
}

const AUTH_SESSION_STORAGE_KEY = 'rss_account_ledger_auth_session_v1';

function readPersistedAuthSession(): { token: string; user: UserAccount } | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as { token?: string; user?: UserAccount };
    if (typeof session.token !== 'string' || !session.token || !session.user?.id || !session.user?.tenantId) {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    }
    return { token: session.token, user: session.user };
  } catch {
    return null;
  }
}

const persistedAuthSession = readPersistedAuthSession();
let inMemoryAuthToken: string | null = persistedAuthSession?.token || null;
let inMemoryCurrentUser: UserAccount | null = persistedAuthSession?.user || null;
let inMemoryTenantUsers: UserAccount[] = [];

function persistAuthSession(): void {
  try {
    if (inMemoryAuthToken && inMemoryCurrentUser) {
      localStorage.setItem(
        AUTH_SESSION_STORAGE_KEY,
        JSON.stringify({ token: inMemoryAuthToken, user: inMemoryCurrentUser })
      );
    } else {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // Keep the in-memory session working if browser storage is unavailable.
  }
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
  persistAuthSession();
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
  persistAuthSession();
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
  whatsappPhone?: string;
  username: string;
  password: string;
  securityQuestion?: string;
  securityAnswer?: string;
}): Promise<{ user: UserAccount; token: string; recoveryKey: string; emailVerificationRequired?: boolean; verificationExpiresAt?: number; message?: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ user: UserAccount; token: string; recoveryKey?: string; emailVerificationRequired?: boolean; verificationExpiresAt?: number; message?: string }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Registration failed.');
  }
  if (data.token) {
    inMemoryAuthToken = data.token;
    inMemoryCurrentUser = data.user;
    inMemoryTenantUsers = [data.user];
  }
  return { user: data.user, token: data.token || '', recoveryKey: data.recoveryKey || '', emailVerificationRequired: data.emailVerificationRequired, verificationExpiresAt: data.verificationExpiresAt, message: data.message };
}

export async function rssCoreLogin(identifier: string, password: string, deviceId: string = getOrCreateLoginDeviceId()): Promise<{
  user?: UserAccount; token?: string; requiresCompanySelection?: boolean; selectionToken?: string;
  companies?: CompanyLoginChoice[]; requiresDeviceVerification?: true; challengeId?: string;
  maskedEmail?: string; expiresInSeconds?: number; message?: string;
}> {
  const res = await fetch('/accounts/ledger/api/rss-core/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password, deviceId }),
  });
  const data = await parseJsonSafe<{
    user?: UserAccount; token?: string; requiresCompanySelection?: boolean; selectionToken?: string;
    companies?: CompanyLoginChoice[]; requiresDeviceVerification?: true; challengeId?: string;
    maskedEmail?: string; expiresInSeconds?: number; message?: string; error?: string;
  }>(res);
  if (!res.ok) throw new Error(data.error || 'Invalid email/username or password.');
  if (data.requiresDeviceVerification && data.challengeId) return data;
  if (data.requiresCompanySelection && data.selectionToken && Array.isArray(data.companies) && data.companies.length > 1) return data;
  if (!data.user || !data.token) throw new Error(data.error || 'Invalid email/username or password.');
  inMemoryAuthToken = data.token; inMemoryCurrentUser = data.user; persistAuthSession();
  return { user: data.user, token: data.token };
}

export async function rssCoreSelectCompany(selectionToken: string, staffId: string, deviceId: string): Promise<{
  user?: UserAccount; token?: string; requiresDeviceVerification?: true; challengeId?: string;
  maskedEmail?: string; expiresInSeconds?: number; message?: string;
}> {
  const res = await fetch('/accounts/ledger/api/rss-core/select-company', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectionToken, staffId, deviceId }),
  });
  const data = await parseJsonSafe<{
    user?: UserAccount; token?: string; requiresDeviceVerification?: true; challengeId?: string;
    maskedEmail?: string; expiresInSeconds?: number; message?: string; error?: string;
  }>(res);
  if (!res.ok) throw new Error(data.error || 'Unable to open the selected company.');
  if (data.requiresDeviceVerification && data.challengeId) return data;
  if (!data.user || !data.token) throw new Error(data.error || 'Unable to open the selected company.');
  inMemoryAuthToken = data.token; inMemoryCurrentUser = data.user; persistAuthSession();
  return { user: data.user, token: data.token };
}

export async function rssCoreVerifyLoginDeviceOtp(challengeId: string, code: string, deviceId: string): Promise<{ user: UserAccount; token: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/verify-login-device', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId, code, deviceId }),
  });
  const data = await parseJsonSafe<{ user?: UserAccount; token?: string; error?: string }>(res);
  if (!res.ok || !data.user || !data.token) throw new Error(data.error || 'Device verification failed.');
  inMemoryAuthToken = data.token; inMemoryCurrentUser = data.user; persistAuthSession();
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

export async function rssCoreVerifyPasswordReset(identifier: string, code: string): Promise<{ resetToken: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/forgot-password/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim().toLowerCase(), code: code.trim() }),
  });
  const data = await parseJsonSafe<{ ok: boolean; resetToken?: string }>(res);
  if (!res.ok || !data.resetToken) {
    throw new Error(data.error || 'The reset code could not be verified.');
  }
  return { resetToken: data.resetToken };
}

export async function rssCoreResetPassword(payload: {
  identifier: string;
  resetToken: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/forgot-password/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{ ok: boolean; message: string }>(res);
  if (!res.ok || !data.ok) {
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
  const data = await parseJsonSafe<{ user: UserAccount; recoveryKey: string; diagnosticCode?: string }>(res);
  if (!res.ok || !data.user) {
    const diagnostic = typeof data.diagnosticCode === 'string'
      ? ` (database diagnostic: ${data.diagnosticCode})`
      : '';
    throw new Error((data.error || 'Failed to create staff user.') + diagnostic);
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

export async function rssCoreResendRegistrationOtp(email: string): Promise<{ ok: boolean; message: string; legacyVerificationLink?: boolean }> {
  const res = await fetch('/accounts/ledger/api/rss-core/resend-verification', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  const data = await parseJsonSafe<{ ok: boolean; message: string; legacyVerificationLink?: boolean }>(res);
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Unable to send a new verification code.');
  }
  return data;
}

export async function rssCoreVerifyRegistrationOtp(email: string, code: string): Promise<{ user: UserAccount; approvalStatus?: string }> {
  const res = await fetch('/accounts/ledger/api/rss-core/verify-registration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
  });
  const data = await parseJsonSafe<{ user: UserAccount; approvalStatus?: string }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Email verification failed.');
  }
  return { user: data.user, approvalStatus: data.approvalStatus };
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
