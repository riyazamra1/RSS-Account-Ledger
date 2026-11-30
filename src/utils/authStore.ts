export interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  role: 'Admin' | 'Manager' | 'Accountant';
  createdAt: string;
  passwordHash?: string;
  passwordSalt?: string;
  passwordUpdatedAt?: string;
}

const USERS_KEY = 'rss_account_ledger_users_v2';
const CURRENT_USER_KEY = 'rss_account_ledger_current_user_v2';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^a-fA-F0-9]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function fallbackSaltedHash(password: string, saltHex: string): string {
  // Deterministic non-reversible fallback only when crypto.subtle is unavailable (e.g., non-HTTPS local preview)
  let h1 = 0x811c9dc5;
  let h2 = 0x6a09e667;
  const input = `${saltHex}:${password}:rss-ledger-v2`;
  for (let round = 0; round < 2048; round++) {
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i) ^ (round & 0xff);
      h1 = Math.imul(h1 ^ ch, 0x01000193);
      h2 = Math.imul(h2 ^ ((ch << 5) | (ch >>> 3)), 0x85ebca6b);
    }
  }
  return `fb$${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Hashes a user password with a per-user random salt using Web Crypto PBKDF2-SHA256 (100,000 iterations).
 */
export async function hashPassword(
  password: string,
  existingSalt?: string
): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || generateSaltHex(16);
  try {
    if (
      typeof crypto !== 'undefined' &&
      crypto.subtle &&
      typeof TextEncoder !== 'undefined'
    ) {
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const saltBytes = hexToBytes(salt);
      const saltBuffer = saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer;
      const derivedBits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations: 100000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return {
        hash: `pbkdf2$${bytesToHex(new Uint8Array(derivedBits))}`,
        salt,
      };
    }
  } catch {
    // Fall through to deterministic fallback
  }

  return {
    hash: fallbackSaltedHash(password, salt),
    salt,
  };
}

export function hasPassword(user: UserAccount | null | undefined): boolean {
  return Boolean(user && user.passwordHash && user.passwordSalt);
}

export async function verifyUserPassword(
  user: UserAccount,
  password: string
): Promise<boolean> {
  if (!user.passwordHash || !user.passwordSalt) {
    return true;
  }
  if (user.passwordHash.startsWith('fb$')) {
    const computed = fallbackSaltedHash(password, user.passwordSalt);
    return timingSafeEqualStr(computed, user.passwordHash);
  }
  const { hash } = await hashPassword(password, user.passwordSalt);
  return timingSafeEqualStr(hash, user.passwordHash);
}

export function getStoredUsers(): UserAccount[] {
  try {
    const saved = localStorage.getItem(USERS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const defaultUsers: UserAccount[] = [
    {
      id: 'usr-admin-1',
      username: 'admin',
      fullName: 'RSS Admin',
      role: 'Admin',
      createdAt: new Date().toISOString(),
    },
  ];
  saveUsers(defaultUsers);
  return defaultUsers;
}

export function saveUsers(users: UserAccount[]) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

export async function updateUserPassword(
  userId: string,
  newPassword: string
): Promise<UserAccount | null> {
  const users = getStoredUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return null;

  const { hash, salt } = await hashPassword(newPassword);
  const updatedUser: UserAccount = {
    ...target,
    passwordHash: hash,
    passwordSalt: salt,
    passwordUpdatedAt: new Date().toISOString(),
  };

  const nextUsers = users.map((u) => (u.id === userId ? updatedUser : u));
  saveUsers(nextUsers);

  const active = getCurrentUser();
  if (active && active.id === userId) {
    setCurrentUser(updatedUser);
  }

  return updatedUser;
}

export function getCurrentUser(): UserAccount | null {
  try {
    const saved = localStorage.getItem(CURRENT_USER_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as UserAccount;
      // Sync latest user metadata (e.g., password status) from USERS_KEY
      const stored = getStoredUsers().find((u) => u.id === parsed.id);
      return stored || parsed;
    }
  } catch {
    // ignore storage errors
  }
  const defaultUser = getStoredUsers()[0] || null;
  if (defaultUser) {
    setCurrentUser(defaultUser);
  }
  return defaultUser;
}

export function setCurrentUser(user: UserAccount | null) {
  try {
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function formatUserAttribution(user: UserAccount | null): string {
  if (!user) return 'RSS Admin (@admin · Admin)';
  return `${user.fullName} (@${user.username} · ${user.role})`;
}
