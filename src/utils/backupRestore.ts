import {
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  CustomerMaster,
  SupplierMaster,
  BankMaster,
  StaffMember,
  StaffSalaryEntry,
  StaffLoanEntry,
  LoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  ExpenseBudgets,
  HistoryLogEntry,
} from '../types';
import { UserAccount } from './authStore';

export const BACKUP_FORMAT_ID = 'RSS_ACCOUNT_LEDGER_BACKUP';
export const BACKUP_SCHEMA_VERSION = 2;
const RECOVERY_POINTS_KEY = 'rss_account_ledger_recovery_points_v2';
const MAX_RECOVERY_POINTS = 5;
const MAX_BACKUP_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface LedgerSnapshotData {
  company: CompanyProfile;
  dayBook: DayBookEntry[];
  sales: SalesEntry[];
  purchases: PurchaseEntry[];
  customers?: CustomerMaster[];
  suppliers?: SupplierMaster[];
  banks?: BankMaster[];
  staffList: StaffMember[];
  salary: StaffSalaryEntry[];
  staffLoans: StaffLoanEntry[];
  loans: LoanEntry[];
  cheques: ChequeEntry[];
  expenses: DailyExpenseEntry[];
  expenseBudgets: ExpenseBudgets;
  history: HistoryLogEntry[];
  currency: string;
  users?: UserAccount[];
}

export interface LedgerBackupPayload {
  format: typeof BACKUP_FORMAT_ID;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  createdBy: string;
  includesUsers: boolean;
  data: LedgerSnapshotData;
}

export interface BackupSummary {
  companyName: string;
  createdAt: string;
  createdBy: string;
  appVersion: string;
  includesUsers: boolean;
  counts: {
    dayBook: number;
    sales: number;
    purchases: number;
    staffList: number;
    salary: number;
    staffLoans: number;
    loans: number;
    cheques: number;
    expenses: number;
    history: number;
    users: number;
  };
}

export interface LocalRecoveryPoint {
  id: string;
  label: string;
  createdAt: string;
  createdBy: string;
  summary: BackupSummary;
  payload: LedgerBackupPayload;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (FORBIDDEN_KEYS.has(key)) return undefined;
    return value;
  });
}

export function createBackupPayload(params: {
  data: LedgerSnapshotData;
  appVersion: string;
  createdBy: string;
  includeUsers: boolean;
  users?: UserAccount[];
}): LedgerBackupPayload {
  const { data, appVersion, createdBy, includeUsers, users } = params;
  return {
    format: BACKUP_FORMAT_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion,
    createdAt: new Date().toISOString(),
    createdBy,
    includesUsers: includeUsers,
    data: {
      ...data,
      users: includeUsers ? users : undefined,
    },
  };
}

export function buildBackupSummary(payload: LedgerBackupPayload): BackupSummary {
  const d = payload.data;
  return {
    companyName: d.company?.name || 'RSS Account Ledger',
    createdAt: payload.createdAt,
    createdBy: payload.createdBy || 'Unknown Operator',
    appVersion: payload.appVersion || '2.0.0',
    includesUsers: Boolean(payload.includesUsers && Array.isArray(d.users) && d.users.length > 0),
    counts: {
      dayBook: Array.isArray(d.dayBook) ? d.dayBook.length : 0,
      sales: Array.isArray(d.sales) ? d.sales.length : 0,
      purchases: Array.isArray(d.purchases) ? d.purchases.length : 0,
      staffList: Array.isArray(d.staffList) ? d.staffList.length : 0,
      salary: Array.isArray(d.salary) ? d.salary.length : 0,
      staffLoans: Array.isArray(d.staffLoans) ? d.staffLoans.length : 0,
      loans: Array.isArray(d.loans) ? d.loans.length : 0,
      cheques: Array.isArray(d.cheques) ? d.cheques.length : 0,
      expenses: Array.isArray(d.expenses) ? d.expenses.length : 0,
      history: Array.isArray(d.history) ? d.history.length : 0,
      users: Array.isArray(d.users) ? d.users.length : 0,
    },
  };
}

export function validateBackupFileText(
  rawText: string,
  fileSizeBytes?: number
):
  | { valid: true; payload: LedgerBackupPayload; summary: BackupSummary }
  | { valid: false; error: string } {
  if (typeof fileSizeBytes === 'number' && fileSizeBytes > MAX_BACKUP_FILE_BYTES) {
    return { valid: false, error: 'Backup file exceeds maximum allowed size (15 MB).' };
  }
  if (!rawText || !rawText.trim()) {
    return { valid: false, error: 'Selected backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = safeJsonParse(rawText);
  } catch {
    return { valid: false, error: 'Invalid JSON format. Please choose a valid RSS Account Ledger (.json) backup file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Backup file structure is not valid.' };
  }

  const obj = parsed as Record<string, unknown>;
  // Support both structured envelope and legacy direct snapshot objects
  const isWrapped = obj.format === BACKUP_FORMAT_ID && obj.data && typeof obj.data === 'object';
  const rawData = (isWrapped ? obj.data : obj) as Record<string, unknown>;

  if (!rawData.company || typeof rawData.company !== 'object') {
    return {
      valid: false,
      error: 'Missing company profile in backup file. Make sure this is an RSS Account Ledger backup.',
    };
  }

  const requiredArrays = [
    'dayBook',
    'sales',
    'purchases',
    'salary',
    'loans',
    'cheques',
    'expenses',
  ] as const;

  for (const field of requiredArrays) {
    if (!Array.isArray(rawData[field])) {
      return {
        valid: false,
        error: `Backup file is missing required ledger table "${field}".`,
      };
    }
  }

  const normalizedCompany = rawData.company as CompanyProfile;
  if (typeof normalizedCompany.name !== 'string' || !normalizedCompany.name.trim()) {
    return { valid: false, error: 'Backup company name is invalid.' };
  }

  const normalizedData: LedgerSnapshotData = {
    company: {
      name: normalizedCompany.name,
      tagline: typeof normalizedCompany.tagline === 'string' ? normalizedCompany.tagline : '',
      taxId: typeof normalizedCompany.taxId === 'string' ? normalizedCompany.taxId : '',
      address: typeof normalizedCompany.address === 'string' ? normalizedCompany.address : '',
      phone: typeof normalizedCompany.phone === 'string' ? normalizedCompany.phone : '',
      email: typeof normalizedCompany.email === 'string' ? normalizedCompany.email : '',
      openingCash: Number(normalizedCompany.openingCash) || 0,
      openingBank: Number(normalizedCompany.openingBank) || 0,
      currencySymbol:
        typeof normalizedCompany.currencySymbol === 'string'
          ? normalizedCompany.currencySymbol
          : 'Rs.',
    },
    dayBook: rawData.dayBook as DayBookEntry[],
    sales: rawData.sales as SalesEntry[],
    purchases: rawData.purchases as PurchaseEntry[],
    customers: Array.isArray(rawData.customers) ? (rawData.customers as CustomerMaster[]) : [],
    suppliers: Array.isArray(rawData.suppliers) ? (rawData.suppliers as SupplierMaster[]) : [],
    banks: Array.isArray(rawData.banks) ? (rawData.banks as BankMaster[]) : [],
    staffList: Array.isArray(rawData.staffList) ? (rawData.staffList as StaffMember[]) : [],
    salary: rawData.salary as StaffSalaryEntry[],
    staffLoans: Array.isArray(rawData.staffLoans) ? (rawData.staffLoans as StaffLoanEntry[]) : [],
    loans: rawData.loans as LoanEntry[],
    cheques: rawData.cheques as ChequeEntry[],
    expenses: rawData.expenses as DailyExpenseEntry[],
    expenseBudgets:
      rawData.expenseBudgets && typeof rawData.expenseBudgets === 'object'
        ? (rawData.expenseBudgets as ExpenseBudgets)
        : ({} as ExpenseBudgets),
    history: Array.isArray(rawData.history) ? (rawData.history as HistoryLogEntry[]) : [],
    currency:
      typeof rawData.currency === 'string'
        ? rawData.currency
        : normalizedCompany.currencySymbol || 'Rs.',
    users: Array.isArray(rawData.users) ? (rawData.users as UserAccount[]) : undefined,
  };

  const payload: LedgerBackupPayload = {
    format: BACKUP_FORMAT_ID,
    schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : BACKUP_SCHEMA_VERSION,
    appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : '2.0.0',
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    createdBy: typeof obj.createdBy === 'string' ? obj.createdBy : 'RSS Operator',
    includesUsers: Boolean(normalizedData.users && normalizedData.users.length > 0),
    data: normalizedData,
  };

  return {
    valid: true,
    payload,
    summary: buildBackupSummary(payload),
  };
}

const ENCRYPTED_BACKUP_PREFIX = 'RSS-ACCOUNT-LEDGER-ENCRYPTED-V1:';

export async function encryptBackupText(plainText: string, password: string): Promise<string> {
  if (!password || password.length < 8) throw new Error('Backup password must contain at least 8 characters.');
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plainText));
  const bytes = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
  bytes.set(salt, 0); bytes.set(iv, salt.length); bytes.set(new Uint8Array(encrypted), salt.length + iv.length);
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return ENCRYPTED_BACKUP_PREFIX + btoa(binary);
}

export async function decryptBackupText(encryptedText: string, password: string): Promise<string> {
  if (!encryptedText.startsWith(ENCRYPTED_BACKUP_PREFIX)) throw new Error('This is not a password-encrypted RSS backup.');
  try {
    const binary = atob(encryptedText.slice(ENCRYPTED_BACKUP_PREFIX.length));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    if (bytes.length < 29) throw new Error('Invalid encrypted backup.');
    const salt = bytes.slice(0, 16), iv = bytes.slice(16, 28), ciphertext = bytes.slice(28);
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(plain);
  } catch { throw new Error('Backup password is incorrect or the encrypted file is damaged.'); }
}

export async function exportBackupToFile(
  payload: LedgerBackupPayload,
  password: string
): Promise<{ fileName: string; downloadUrl: string; isServerUrl: boolean }> {
  const safeBase = (payload.data.company.name || 'RSS_Account_Ledger')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const fileName = `${safeBase}_Backup_${stamp}.rssbackup`;
  const jsonText = await encryptBackupText(JSON.stringify(payload, null, 2), password);

  // Try server-backed download endpoint first so sandboxed iframes & desktop apps download reliably
  try {
    const res = await fetch('/api/prepare-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName, backup: payload }),
    });
    if (res.ok) {
      const data = (await res.json()) as { downloadUrl: string; fileName: string };
      const anchor = document.createElement('a');
      anchor.href = data.downloadUrl;
      anchor.download = data.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { fileName: data.fileName, downloadUrl: data.downloadUrl, isServerUrl: true };
    }
  } catch {
    // Fall back to direct browser Blob download
  }

  const blob = new Blob([jsonText], { type: 'application/octet-stream' });
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  return { fileName, downloadUrl: blobUrl, isServerUrl: false };
}

function getRecoveryPointsKey(tenantId?: string): string {
  return tenantId
    ? `${RECOVERY_POINTS_KEY}_${tenantId}`
    : RECOVERY_POINTS_KEY;
}

export function getLocalRecoveryPoints(tenantId?: string): LocalRecoveryPoint[] {
  try {
    const saved = localStorage.getItem(getRecoveryPointsKey(tenantId));
    if (!saved) return [];
    const parsed = safeJsonParse(saved);
    if (Array.isArray(parsed)) return parsed as LocalRecoveryPoint[];
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveLocalRecoveryPoint(
  label: string,
  payload: LedgerBackupPayload,
  tenantId?: string
): LocalRecoveryPoint[] {
  const point: LocalRecoveryPoint = {
    id: `rp-${Date.now()}`,
    label,
    createdAt: new Date().toISOString(),
    createdBy: payload.createdBy,
    summary: buildBackupSummary(payload),
    payload,
  };
  const storageKey = getRecoveryPointsKey(tenantId);
  const existing = getLocalRecoveryPoints(tenantId);
  const next = [point, ...existing].slice(0, MAX_RECOVERY_POINTS);
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // If quota is tight, keep just the newest 2 checkpoints
    try {
      const trimmed = next.slice(0, 2);
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      return existing;
    }
  }
  return next;
}

export function deleteLocalRecoveryPoint(
  id: string,
  tenantId?: string
): LocalRecoveryPoint[] {
  const next = getLocalRecoveryPoints(tenantId).filter((p) => p.id !== id);
  try {
    localStorage.setItem(getRecoveryPointsKey(tenantId), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
