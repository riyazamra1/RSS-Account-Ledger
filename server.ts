import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFormattedExcelBuffer } from './src/utils/excelExporter.ts';
import type { ExcelWorkbookData } from './src/utils/excelExporter.ts';
import { Pool } from '@neondatabase/serverless';

const currentFile =
  typeof __filename !== 'undefined' ? __filename : fileURLToPath(import.meta.url);
const currentDir =
  typeof __dirname !== 'undefined' ? __dirname : path.dirname(currentFile);
const APP_ROOT = process.env.RSS_APP_ROOT || currentDir;

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_MIME = 'application/pdf';
const DEFAULT_FILE_NAME = 'RSS_Account_Ledger_Accounts.xlsx';
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHED_FILES = 40;

const JSON_MIME = 'application/json; charset=utf-8';
const DEFAULT_BACKUP_NAME = 'RSS_Account_Ledger_Backup.json';
const DEFAULT_PROFILE_LOGO_URL =
  '/assets/aistudio/Razeen_Smart_Solution_Account_Ledger_Logo_9737323b.png';

const DATA_ROOT = process.env.RSS_DATA_DIR || path.resolve(APP_ROOT, '.rss-core-data');
const RSS_CORE_DB_FILE = path.join(DATA_ROOT, 'rss-core-ecosystem.json');
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

// This optional desktop-side mirror may connect only to the Ledger's dedicated database.
// Never fall back to generic/shared DATABASE_URL or another product's Neon connection.
const neonConnectionString = process.env.RSS_ACCOUNT_LEDGER_DATABASE_URL;
let neonPool: Pool | null = null;
let neonReady: Promise<void> = Promise.resolve();
if (neonConnectionString) {
  try {
    neonPool = new Pool({ connectionString: neonConnectionString });
    neonReady = neonPool.query(`
      CREATE TABLE IF NOT EXISTS rss_core_ecosystem_store (
        id VARCHAR(64) PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `).then(() => undefined).catch((err) => {
      console.error('Failed to initialize Neon database table:', err);
      throw err;
    });
    console.log('Neon database integration initialized for RSS Core ecosystem.');
  } catch (err) {
    console.error('Failed to connect to Neon database:', err);
    neonPool = null;
  }
}

if (process.env.NODE_ENV === 'production' && !neonConnectionString) {
  throw new Error(
    'RSS_ACCOUNT_LEDGER_DATABASE_URL is required in production. Refusing to start with local-file-only account storage.'
  );
}

const ALLOWED_WORKSPACE_KEYS = new Set([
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
]);

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type UserRole = 'Admin' | 'Manager' | 'Accountant';

interface RssCoreUserRecord {
  id: string;
  tenantId: string;
  email: string;
  username: string;
  fullName: string;
  businessName?: string;
  role: UserRole;
  isWorkspaceOwner: boolean;
  profileImageUrl?: string;
  passwordHash: string;
  passwordSalt: string;
  recoveryKeyHash?: string;
  recoveryKeySalt?: string;
  securityQuestion?: string;
  recoveryAnswerHash?: string;
  recoveryAnswerSalt?: string;
  createdAt: string;
  passwordUpdatedAt?: string;
  emailVerified?: boolean;
  verificationCode?: string;
  welcomeEmailLog?: string;
}

interface RssCoreWorkspaceRecord {
  tenantId: string;
  updatedAt: string;
  data: Record<string, unknown>;
}

interface RssCoreDatabase {
  version: number;
  users: RssCoreUserRecord[];
  workspaces: Record<string, RssCoreWorkspaceRecord>;
}

interface VerifiedAuthContext {
  userId: string;
  tenantId: string;
  role: UserRole;
  isWorkspaceOwner: boolean;
  user: RssCoreUserRecord;
}

function getSessionSecret(): Buffer {
  const configured = process.env.RSS_CORE_SESSION_SECRET?.trim();
  if (configured) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

function stripForbiddenKeys(input: unknown, depth = 0): unknown {
  if (depth > 16 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripForbiddenKeys(item, depth + 1));
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
    clean[key] = stripForbiddenKeys(value, depth + 1);
  }
  return clean;
}

function loadRssCoreDb(): RssCoreDatabase {
  try {
    if (fs.existsSync(RSS_CORE_DB_FILE)) {
      const raw = fs.readFileSync(RSS_CORE_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<RssCoreDatabase>;
      if (parsed && Array.isArray(parsed.users) && parsed.workspaces && typeof parsed.workspaces === 'object') {
        return {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          users: parsed.users,
          workspaces: parsed.workspaces,
        };
      }
    }
  } catch (err) {
    console.error('Failed to read RSS Core database, initializing clean store:', err);
  }
  return { version: 1, users: [], workspaces: {} };
}

async function saveRssCoreDb(db: RssCoreDatabase): Promise<void> {
  // Neon is the durable source of truth whenever configured. Never report a
  // successful API write until PostgreSQL has acknowledged the commit.
  if (neonPool) {
    await neonReady;
    const payloadStr = JSON.stringify(db);
    await neonPool.query(
      `INSERT INTO rss_core_ecosystem_store (id, payload, updated_at) VALUES ('main_ecosystem', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET payload = $1, updated_at = CURRENT_TIMESTAMP`,
      [payloadStr]
    );
  }

  // Keep a local recovery/cache copy only after the authoritative DB write.
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  const tmpFile = `${RSS_CORE_DB_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, RSS_CORE_DB_FILE);
}

function hashSecretServer(secret: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { hash, salt };
}

function verifySecretServer(secret: string, expectedHash?: string, salt?: string): boolean {
  if (!expectedHash || !salt) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function generateRecoveryKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const group = () =>
    Array.from(crypto.randomBytes(4))
      .map((b) => chars[b % chars.length])
      .join('');
  return `RSS-${group()}-${group()}-${group()}`;
}

function signSessionToken(user: RssCoreUserRecord): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.id,
      tid: user.tenantId,
      role: user.role,
      exp: Date.now() + SESSION_TTL_MS,
    }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string, db: RssCoreDatabase): VerifiedAuthContext | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payloadB64)
      .digest('base64url');
    const actualBuf = Buffer.from(sigB64, 'utf-8');
    const expectedBuf = Buffer.from(expectedSig, 'utf-8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      uid?: string;
      tid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.tid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    const user = db.users.find((u) => u.id === parsed.uid && u.tenantId === parsed.tid);
    if (!user) return null;
    return {
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      isWorkspaceOwner: Boolean(user.isWorkspaceOwner),
      user,
    };
  } catch {
    return null;
  }
}

function toPublicUser(user: RssCoreUserRecord) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    email: user.email,
    username: user.username,
    fullName: user.fullName,
    businessName: user.businessName || user.fullName,
    role: user.role,
    isWorkspaceOwner: Boolean(user.isWorkspaceOwner),
    profileImageUrl: user.profileImageUrl || DEFAULT_PROFILE_LOGO_URL,
    hasPassword: Boolean(user.passwordHash && user.passwordSalt),
    hasSecurityQuestion: Boolean(user.securityQuestion && user.recoveryAnswerHash),
    securityQuestion: user.securityQuestion || undefined,
    hasRecoveryKey: Boolean(user.recoveryKeyHash),
    createdAt: user.createdAt,
    passwordUpdatedAt: user.passwordUpdatedAt,
    emailVerified: Boolean(user.emailVerified),
  };
}

function sanitizeProfileImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 650_000) return undefined;
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return undefined;
}

function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '');
}

function buildInitialWorkspaceData(businessName: string, email: string): Record<string, unknown> {
  return {
    company: {
      name: businessName || 'RSS Account Ledger',
      tagline: 'Offline Accounting, Day Book & Financial Suite',
      taxId: '',
      address: '',
      phone: '',
      email,
      openingCash: 0,
      openingBank: 0,
      currencySymbol: 'Rs.',
    },
    daybook: [],
    sales: [],
    purchases: [],
    customers: [],
    suppliers: [],
    banks: [],
    salary: [],
    staff_loans: [],
    loans: [],
    cheques: [],
    expenses: [],
    staffList: [],
    history: [],
    currency_v2: 'Rs.',
  };
}

interface CachedWorkbook {
  buffer: Buffer;
  fileName: string;
  createdAt: number;
}

const exportCache = new Map<string, CachedWorkbook>();
const pdfCache = new Map<string, CachedWorkbook>();
const backupCache = new Map<string, CachedWorkbook>();

function readPackageVersion(): string {
  try {
    const pkgPath = path.resolve(APP_ROOT, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '2.0.0';
  } catch {
    return '2.0.0';
  }
}

function isSafeHttpsUpdateUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function pruneCacheMap(cache: Map<string, CachedWorkbook>) {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
  while (cache.size > MAX_CACHED_FILES) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }
}

function pruneExportCache() {
  pruneCacheMap(exportCache);
}

function sanitizeFileName(raw: string, ext = '.xlsx', fallback = DEFAULT_FILE_NAME): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith(ext) ? cleaned : `${cleaned}${ext}`;
}

function sendExcelAttachment(
  res: express.Response,
  buffer: Buffer,
  fileName: string
) {
  const safeName = sanitizeFileName(fileName, '.xlsx', DEFAULT_FILE_NAME);
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeName}"`
  );
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(buffer);
}

function sendPdfResponse(
  res: express.Response,
  buffer: Buffer,
  fileName: string,
  inline = false
) {
  const safeName = sanitizeFileName(fileName, '.pdf', 'Document.pdf');
  res.setHeader('Content-Type', PDF_MIME);
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`
  );
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(buffer);
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '15mb' }));

  const requireRssCoreAuth = (
    req: express.Request,
    res: express.Response
  ): { auth: VerifiedAuthContext; db: RssCoreDatabase } | null => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return null;
    }
    const db = loadRssCoreDb();
    const auth = verifySessionToken(token, db);
    if (!auth) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return null;
    }
    return { auth, db };
  };

  // Health endpoint for Electron desktop launcher and uptime checks
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      app: 'RSS Account Ledger',
      version: readPackageVersion(),
    });
  });

  // Seamless in-place version & auto-update check endpoint
  app.get('/api/version', async (_req, res) => {
    const currentVersion = readPackageVersion();
    res.setHeader('Cache-Control', 'no-store');

    const feedUrl = process.env.RSS_UPDATE_FEED_URL?.trim();
    if (feedUrl && isSafeHttpsUpdateUrl(feedUrl)) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const upstream = await fetch(feedUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        clearTimeout(timeout);
        if (upstream.ok) {
          const remote = (await upstream.json()) as {
            version?: string;
            releaseNotes?: string;
          };
          if (typeof remote.version === 'string' && remote.version.trim()) {
            res.json({
              version: currentVersion,
              latestVersion: remote.version.trim(),
              releaseNotes:
                typeof remote.releaseNotes === 'string'
                  ? remote.releaseNotes.slice(0, 500)
                  : undefined,
            });
            return;
          }
        }
      } catch {
        // Offline or unreachable feed: cleanly report local version
      }
    }

    res.json({
      version: currentVersion,
      latestVersion: currentVersion,
      releaseNotes:
        'Full Backup & Restore, Password-Protected Offline Users, Auto-Linked Entities & Staff Loan Salary Credits.',
    });
  });

  // ---------------------------------------------------------------------------
  // RSS Core Ecosystem Authentication, Isolated Customer Workspaces & Staff APIs
  // ---------------------------------------------------------------------------

  // Register a brand-new Customer Workspace (completely isolated from all other customers)
  app.post('/api/rss-core/register', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const businessName =
        typeof body.businessName === 'string' && body.businessName.trim()
          ? body.businessName.trim()
          : fullName;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const rawUsername = typeof body.username === 'string' ? body.username : '';
      const username = normalizeUsername(rawUsername);
      const password = typeof body.password === 'string' ? body.password : '';
      const securityQuestion =
        typeof body.securityQuestion === 'string' ? body.securityQuestion.trim() : '';
      const securityAnswer =
        typeof body.securityAnswer === 'string' ? body.securityAnswer.trim().toLowerCase() : '';

      if (!fullName || fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address for your RSS Core account.' });
        return;
      }
      if (!username || username.length < 2) {
        res.status(400).json({ error: 'Username must be at least 2 characters (letters, numbers, underscore).' });
        return;
      }
      if (password.length < 4) {
        res.status(400).json({ error: 'Password must be at least 4 characters long.' });
        return;
      }

      const db = loadRssCoreDb();
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: `Email "${email}" is already registered in RSS Core.` });
        return;
      }
      if (db.users.some((u) => u.username.toLowerCase() === username)) {
        res.status(409).json({ error: `Username "@${username}" is already taken.` });
        return;
      }

      const tenantId = `tenant_${crypto.randomUUID()}`;
      const userId = `usr_${crypto.randomUUID()}`;
      const pwdHashed = hashSecretServer(password);
      const recoveryKey = generateRecoveryKey();
      const rkHashed = hashSecretServer(recoveryKey);
      const secHashed =
        securityQuestion && securityAnswer ? hashSecretServer(securityAnswer) : null;

      const now = new Date().toISOString();
      const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
      const welcomeEmailLog = `Subject: Welcome to Razeen Smart Solution RSS Core Ecosystem!
Dear ${fullName},

Welcome to Razeen Smart Solution Account Ledger & RSS Core Ecosystem!
Your isolated corporate customer workspace has been successfully provisioned.

Your Email Verification Code is: ${verificationCode}

Please enter this 6-digit code in your ledger security settings to verify your email address and activate full ecosystem sync.

Best regards,
Razeen Smart Solution Security & Cloud Team`;

      const newUser: RssCoreUserRecord = {
        id: userId,
        tenantId,
        email,
        username,
        fullName,
        businessName,
        role: 'Admin',
        isWorkspaceOwner: true,
        profileImageUrl: DEFAULT_PROFILE_LOGO_URL,
        passwordHash: pwdHashed.hash,
        passwordSalt: pwdHashed.salt,
        recoveryKeyHash: rkHashed.hash,
        recoveryKeySalt: rkHashed.salt,
        securityQuestion: securityQuestion || undefined,
        recoveryAnswerHash: secHashed?.hash,
        recoveryAnswerSalt: secHashed?.salt,
        createdAt: now,
        passwordUpdatedAt: now,
        emailVerified: false,
        verificationCode,
        welcomeEmailLog,
      };

      db.users.push(newUser);
      db.workspaces[tenantId] = {
        tenantId,
        updatedAt: now,
        data: buildInitialWorkspaceData(businessName, email),
      };
      await saveRssCoreDb(db);

      const token = signSessionToken(newUser);
      res.status(201).json({
        token,
        user: toPublicUser(newUser),
        recoveryKey,
      });
    } catch (err) {
      console.error('RSS Core register error:', err);
      res.status(500).json({ error: 'Failed to create RSS Core account.' });
    }
  });

  // Sign in by Email OR Username + Password (returns JWT/HMAC Bearer token for JS memory)
  app.post('/api/rss-core/login', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!identifier || !password) {
        res.status(400).json({ error: 'Please enter both Email/Username and Password.' });
        return;
      }

      const db = loadRssCoreDb();
      const user = db.users.find(
        (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
      );

      if (!user || !verifySecretServer(password, user.passwordHash, user.passwordSalt)) {
        res.status(401).json({ error: 'Invalid email/username or password.' });
        return;
      }

      if (!db.workspaces[user.tenantId]) {
        db.workspaces[user.tenantId] = {
          tenantId: user.tenantId,
          updatedAt: new Date().toISOString(),
          data: buildInitialWorkspaceData(user.businessName || user.fullName, user.email),
        };
        await saveRssCoreDb(db);
      }

      const token = signSessionToken(user);
      res.json({
        token,
        user: toPublicUser(user),
      });
    } catch (err) {
      console.error('RSS Core login error:', err);
      res.status(500).json({ error: 'Sign in failed. Please try again.' });
    }
  });

  // Forgot Password Step 1: Lookup user recovery options by Email or Username
  app.post('/api/rss-core/forgot-password/lookup', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      if (!identifier) {
        res.status(400).json({ error: 'Please enter your registered Email or Username.' });
        return;
      }

      const db = loadRssCoreDb();
      const user = db.users.find(
        (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
      );

      if (!user) {
        res.json({ found: false });
        return;
      }

      res.json({
        found: true,
        fullName: user.fullName,
        maskedEmail: maskEmailAddress(user.email),
        hasSecurityQuestion: Boolean(user.securityQuestion && user.recoveryAnswerHash),
        securityQuestion: user.securityQuestion || null,
        hasRecoveryKey: Boolean(user.recoveryKeyHash),
      });
    } catch {
      res.status(500).json({ error: 'Unable to look up account.' });
    }
  });

  // Forgot Password Step 2: Verify Security Answer OR Recovery Key & reset password
  app.post('/api/rss-core/forgot-password/reset', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      const method = body.method === 'security_answer' ? 'security_answer' : 'recovery_key';
      const proof = typeof body.proof === 'string' ? body.proof : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!identifier || !proof.trim()) {
        res.status(400).json({ error: 'Account identifier and verification answer/key are required.' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ error: 'New password must be at least 4 characters long.' });
        return;
      }

      const db = loadRssCoreDb();
      const userIndex = db.users.findIndex(
        (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
      );
      if (userIndex === -1) {
        res.status(404).json({ error: 'Account not found in RSS Core Ecosystem.' });
        return;
      }

      const user = db.users[userIndex];
      const verified =
        method === 'security_answer'
          ? verifySecretServer(
              proof.trim().toLowerCase(),
              user.recoveryAnswerHash,
              user.recoveryAnswerSalt
            )
          : verifySecretServer(
              proof.trim().toUpperCase(),
              user.recoveryKeyHash,
              user.recoveryKeySalt
            );

      if (!verified) {
        res.status(403).json({
          error:
            method === 'security_answer'
              ? 'Security answer does not match our records.'
              : 'Invalid RSS Core Recovery Key.',
        });
        return;
      }

      const nextPwd = hashSecretServer(newPassword);
      const now = new Date().toISOString();
      db.users[userIndex] = {
        ...user,
        passwordHash: nextPwd.hash,
        passwordSalt: nextPwd.salt,
        passwordUpdatedAt: now,
      };
      await saveRssCoreDb(db);

      res.json({
        ok: true,
        message: `Password reset successfully for ${user.fullName}. Please sign in with your new password.`,
      });
    } catch (err) {
      console.error('Password reset error:', err);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  });

  // Load isolated workspace data & shared staff list ONLY for caller's tenantId
  app.get('/api/rss-core/workspace', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const workspace = db.workspaces[auth.tenantId] || {
      tenantId: auth.tenantId,
      updatedAt: new Date().toISOString(),
      data: buildInitialWorkspaceData(auth.user.businessName || auth.user.fullName, auth.user.email),
    };
    const tenantUsers = db.users
      .filter((u) => u.tenantId === auth.tenantId)
      .map(toPublicUser);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      tenantId: auth.tenantId,
      updatedAt: workspace.updatedAt,
      data: workspace.data,
      users: tenantUsers,
    });
  });

  // Save full workspace snapshot ONLY into caller's tenantId
  app.put('/api/rss-core/workspace', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const body = req.body as { data?: Record<string, unknown> };
    if (!body || !body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }

    const existing = db.workspaces[auth.tenantId]?.data || {};
    const nextData: Record<string, unknown> = { ...existing };
    for (const [k, v] of Object.entries(body.data)) {
      if (ALLOWED_WORKSPACE_KEYS.has(k)) {
        nextData[k] = stripForbiddenKeys(v);
      }
    }

    const updatedAt = new Date().toISOString();
    db.workspaces[auth.tenantId] = {
      tenantId: auth.tenantId,
      updatedAt,
      data: nextData,
    };
    await saveRssCoreDb(db);
    res.json({ ok: true, updatedAt });
  });

  // Save a single ledger collection/setting key strictly inside caller's tenantId
  app.put('/api/rss-core/workspace/key/:key', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const key = req.params.key;
    if (!ALLOWED_WORKSPACE_KEYS.has(key)) {
      res.status(400).json({ error: 'Unsupported workspace key.' });
      return;
    }

    const body = req.body as { value?: unknown };
    if (!body || !('value' in body)) {
      res.status(400).json({ error: 'Missing value in request body.' });
      return;
    }

    const existing = db.workspaces[auth.tenantId] || {
      tenantId: auth.tenantId,
      updatedAt: new Date().toISOString(),
      data: {},
    };
    existing.data[key] = stripForbiddenKeys(body.value);
    existing.updatedAt = new Date().toISOString();
    db.workspaces[auth.tenantId] = existing;
    await saveRssCoreDb(db);

    res.json({ ok: true, updatedAt: existing.updatedAt });
  });

  // Reset ledger data ONLY inside caller's tenantId (preserves users & emails)
  app.post('/api/rss-core/workspace/reset', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const existingHistory = Array.isArray(db.workspaces[auth.tenantId]?.data?.history)
      ? db.workspaces[auth.tenantId].data.history
      : [];
    const freshData = buildInitialWorkspaceData(
      auth.user.businessName || auth.user.fullName,
      auth.user.email
    );
    freshData.history = existingHistory;

    const updatedAt = new Date().toISOString();
    db.workspaces[auth.tenantId] = {
      tenantId: auth.tenantId,
      updatedAt,
      data: freshData,
    };
    await saveRssCoreDb(db);
    res.json({ ok: true, updatedAt });
  });

  // List staff users belonging strictly to caller's customer workspace
  app.get('/api/rss-core/staff', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;
    const tenantUsers = db.users
      .filter((u) => u.tenantId === auth.tenantId)
      .map(toPublicUser);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ users: tenantUsers });
  });

  // Create a Staff User inside caller's SAME tenantId (shares the same customer workspace data)
  app.post('/api/rss-core/staff', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    if (!auth.isWorkspaceOwner && auth.role !== 'Admin' && auth.role !== 'Manager') {
      res.status(403).json({ error: 'Only Workspace Owner, Admin, or Manager can add staff users.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
    const password = typeof body.password === 'string' ? body.password : '';
    const roleRaw = body.role;
    const role: UserRole =
      roleRaw === 'Admin' || roleRaw === 'Manager' || roleRaw === 'Accountant'
        ? roleRaw
        : 'Accountant';
    const securityQuestion =
      typeof body.securityQuestion === 'string' ? body.securityQuestion.trim() : '';
    const securityAnswer =
      typeof body.securityAnswer === 'string' ? body.securityAnswer.trim().toLowerCase() : '';

    if (!fullName || !isValidEmail(email) || !username || username.length < 2 || password.length < 4) {
      res.status(400).json({
        error: 'Please enter valid Full Name, Email, Username, and Password (min 4 characters).',
      });
      return;
    }

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: `Email "${email}" is already registered.` });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `Username "@${username}" is already taken.` });
      return;
    }

    const pwdHashed = hashSecretServer(password);
    const recoveryKey = generateRecoveryKey();
    const rkHashed = hashSecretServer(recoveryKey);
    const secHashed =
      securityQuestion && securityAnswer ? hashSecretServer(securityAnswer) : null;
    const now = new Date().toISOString();

    const staffUser: RssCoreUserRecord = {
      id: `usr_${crypto.randomUUID()}`,
      tenantId: auth.tenantId, // Strictly shares caller's isolated workspace!
      email,
      username,
      fullName,
      businessName: auth.user.businessName || auth.user.fullName,
      role,
      isWorkspaceOwner: false,
      profileImageUrl: DEFAULT_PROFILE_LOGO_URL,
      passwordHash: pwdHashed.hash,
      passwordSalt: pwdHashed.salt,
      recoveryKeyHash: rkHashed.hash,
      recoveryKeySalt: rkHashed.salt,
      securityQuestion: securityQuestion || undefined,
      recoveryAnswerHash: secHashed?.hash,
      recoveryAnswerSalt: secHashed?.salt,
      createdAt: now,
      passwordUpdatedAt: now,
    };

    db.users.push(staffUser);
    await saveRssCoreDb(db);

    res.status(201).json({
      user: toPublicUser(staffUser),
      recoveryKey,
    });
  });

  // Update password for self (with currentPassword) or staff in same tenantId (by Admin/Owner)
  app.put('/api/rss-core/staff/:id/password', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const targetId = req.params.id;
    const idx = db.users.findIndex((u) => u.id === targetId && u.tenantId === auth.tenantId);
    if (idx === -1) {
      res.status(404).json({ error: 'Staff profile not found in this workspace.' });
      return;
    }

    const target = db.users[idx];
    const body = req.body as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 4) {
      res.status(400).json({ error: 'New password must be at least 4 characters long.' });
      return;
    }

    const isSelf = target.id === auth.userId;
    const isAdminOrOwner = auth.isWorkspaceOwner || auth.role === 'Admin';

    if (!isSelf && !isAdminOrOwner) {
      res.status(403).json({ error: 'Only Workspace Owner or Admin can reset another staff member password.' });
      return;
    }

    if (isSelf) {
      if (!currentPassword || !verifySecretServer(currentPassword, target.passwordHash, target.passwordSalt)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const nextPwd = hashSecretServer(newPassword);
    db.users[idx] = {
      ...target,
      passwordHash: nextPwd.hash,
      passwordSalt: nextPwd.salt,
      passwordUpdatedAt: new Date().toISOString(),
    };
    await saveRssCoreDb(db);

    res.json({ user: toPublicUser(db.users[idx]) });
  });

  // Remove a staff user inside same tenantId (cannot remove workspace owner or self)
  app.delete('/api/rss-core/staff/:id', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    if (!auth.isWorkspaceOwner && auth.role !== 'Admin') {
      res.status(403).json({ error: 'Only Workspace Owner or Admin can remove staff accounts.' });
      return;
    }

    const targetId = req.params.id;
    if (targetId === auth.userId) {
      res.status(400).json({ error: 'You cannot delete the currently signed-in account.' });
      return;
    }

    const target = db.users.find((u) => u.id === targetId && u.tenantId === auth.tenantId);
    if (!target) {
      res.status(404).json({ error: 'Staff user not found.' });
      return;
    }
    if (target.isWorkspaceOwner) {
      res.status(400).json({ error: 'Workspace Owner account cannot be deleted.' });
      return;
    }

    db.users = db.users.filter((u) => u.id !== targetId);
    await saveRssCoreDb(db);
    res.json({ ok: true });
  });

  // Update logged-in user profile (name, email, avatar, security question/recovery key)
  app.put('/api/rss-core/profile', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;

    const idx = db.users.findIndex((u) => u.id === auth.userId && u.tenantId === auth.tenantId);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const current = db.users[idx];
    const body = req.body as Record<string, unknown>;
    const fullName =
      typeof body.fullName === 'string' && body.fullName.trim()
        ? body.fullName.trim()
        : current.fullName;
    const email =
      typeof body.email === 'string' && body.email.trim()
        ? body.email.trim().toLowerCase()
        : current.email;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (
      email !== current.email &&
      db.users.some((u) => u.id !== current.id && u.email.toLowerCase() === email)
    ) {
      res.status(409).json({ error: `Email "${email}" is already used by another account.` });
      return;
    }

    let nextProfileImage = current.profileImageUrl;
    if ('profileImageUrl' in body) {
      nextProfileImage =
        body.profileImageUrl === null || body.profileImageUrl === ''
          ? DEFAULT_PROFILE_LOGO_URL
          : sanitizeProfileImageUrl(body.profileImageUrl) || DEFAULT_PROFILE_LOGO_URL;
    }

    let nextQuestion = current.securityQuestion;
    let nextAnswerHash = current.recoveryAnswerHash;
    let nextAnswerSalt = current.recoveryAnswerSalt;
    if (
      typeof body.securityQuestion === 'string' &&
      body.securityQuestion.trim() &&
      typeof body.securityAnswer === 'string' &&
      body.securityAnswer.trim()
    ) {
      const hashed = hashSecretServer(body.securityAnswer.trim().toLowerCase());
      nextQuestion = body.securityQuestion.trim();
      nextAnswerHash = hashed.hash;
      nextAnswerSalt = hashed.salt;
    }

    let generatedRecoveryKey: string | undefined;
    let nextRkHash = current.recoveryKeyHash;
    let nextRkSalt = current.recoveryKeySalt;
    if (body.regenerateRecoveryKey === true) {
      generatedRecoveryKey = generateRecoveryKey();
      const hashedRk = hashSecretServer(generatedRecoveryKey);
      nextRkHash = hashedRk.hash;
      nextRkSalt = hashedRk.salt;
    }

    db.users[idx] = {
      ...current,
      fullName,
      email,
      profileImageUrl: nextProfileImage,
      securityQuestion: nextQuestion,
      recoveryAnswerHash: nextAnswerHash,
      recoveryAnswerSalt: nextAnswerSalt,
      recoveryKeyHash: nextRkHash,
      recoveryKeySalt: nextRkSalt,
    };
    await saveRssCoreDb(db);

    res.json({
      user: toPublicUser(db.users[idx]),
      ...(generatedRecoveryKey ? { recoveryKey: generatedRecoveryKey } : {}),
    });
  });

  // Verify Email with 6-digit code
  app.post('/api/rss-core/verify-email', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;
    const body = req.body as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';

    const idx = db.users.findIndex((u) => u.id === auth.userId);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const user = db.users[idx];
    if (user.emailVerified) {
      res.json({ ok: true, user: toPublicUser(user) });
      return;
    }

    if (!user.verificationCode || user.verificationCode !== code) {
      res.status(400).json({ error: 'Invalid verification code. Please check your Welcome Email inbox.' });
      return;
    }

    db.users[idx] = {
      ...user,
      emailVerified: true,
    };
    await saveRssCoreDb(db);
    res.json({ ok: true, user: toPublicUser(db.users[idx]) });
  });

  // Get Welcome Email & Verification Inbox
  app.get('/api/rss-core/welcome-email', async (req, res) => {
    const ctx = requireRssCoreAuth(req, res);
    if (!ctx) return;
    const { auth, db } = ctx;
    const user = db.users.find((u) => u.id === auth.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      email: user.email,
      fullName: user.fullName,
      emailVerified: Boolean(user.emailVerified),
      welcomeEmailLog: user.welcomeEmailLog || 'Welcome email log unavailable.',
      verificationCode: user.verificationCode || '------',
    });
  });

  // Prepare a validated JSON backup snapshot for reliable download
  app.post('/api/prepare-backup', async (req, res) => {
    try {
      const body = req.body as { fileName?: string; backup?: Record<string, unknown> };
      if (!body || !body.backup || typeof body.backup !== 'object') {
        res.status(400).json({ error: 'Invalid backup payload.' });
        return;
      }
      const serialized = JSON.stringify(body.backup, null, 2);
      const buffer = Buffer.from(serialized, 'utf-8');
      if (buffer.length > 15 * 1024 * 1024) {
        res.status(413).json({ error: 'Backup exceeds 15 MB limit.' });
        return;
      }
      const fileName = sanitizeFileName(
        typeof body.fileName === 'string' ? body.fileName : DEFAULT_BACKUP_NAME,
        '.json',
        DEFAULT_BACKUP_NAME
      );

      pruneCacheMap(backupCache);
      const token = crypto.randomBytes(12).toString('hex');
      backupCache.set(token, {
        buffer,
        fileName,
        createdAt: Date.now(),
      });

      res.json({
        downloadUrl: `/api/download-backup/${token}`,
        fileName,
      });
    } catch (err) {
      console.error('Failed to prepare backup download:', err);
      res.status(500).json({ error: 'Failed to prepare backup download.' });
    }
  });

  app.get('/api/download-backup/:token', async (req, res) => {
    pruneCacheMap(backupCache);
    const token = req.params.token;
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      res.status(400).json({ error: 'Invalid backup download token.' });
      return;
    }
    const cached = backupCache.get(token);
    if (!cached) {
      res.status(404).json({
        error: 'Backup link expired. Please click Download Full Backup again.',
      });
      return;
    }
    const safeName = sanitizeFileName(cached.fileName, '.json', DEFAULT_BACKUP_NAME);
    res.setHeader('Content-Type', JSON_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Length', String(cached.buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(cached.buffer);
  });

  // Cache a generated PDF document and return a direct shareable download URL
  app.post('/api/prepare-pdf', async (req, res) => {
    try {
      const body = req.body as { fileName?: string; pdfBase64?: string };
      if (!body || typeof body.pdfBase64 !== 'string' || body.pdfBase64.length < 100) {
        res.status(400).json({ error: 'Invalid PDF payload.' });
        return;
      }

      const buffer = Buffer.from(body.pdfBase64, 'base64');
      // Verify PDF magic header (%PDF-)
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Payload is not a valid PDF document.' });
        return;
      }

      const fileName = sanitizeFileName(
        typeof body.fileName === 'string' ? body.fileName : 'Document.pdf',
        '.pdf',
        'Document.pdf'
      );

      pruneCacheMap(pdfCache);
      const token = crypto.randomBytes(12).toString('hex');
      pdfCache.set(token, {
        buffer,
        fileName,
        createdAt: Date.now(),
      });

      res.json({
        downloadUrl: `/api/download-pdf/${token}`,
        fileName,
      });
    } catch (err) {
      console.error('Failed to prepare PDF export:', err);
      res.status(500).json({ error: 'Failed to prepare PDF download.' });
    }
  });

  // Download or view a cached PDF document by token
  app.get('/api/download-pdf/:token', async (req, res) => {
    pruneCacheMap(pdfCache);
    const token = req.params.token;
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      res.status(400).json({ error: 'Invalid PDF download token.' });
      return;
    }
    const cached = pdfCache.get(token);
    if (!cached) {
      res.status(404).json({
        error: 'This PDF download link has expired. Please click Save as PDF again to generate a fresh link.',
      });
      return;
    }
    const inline = req.query.view === '1';
    sendPdfResponse(res, cached.buffer, cached.fileName, inline);
  });

  // Generate and cache a live formatted Excel workbook from current client ledger state
  app.post('/api/prepare-excel', async (req, res) => {
    try {
      const body = req.body as Partial<ExcelWorkbookData>;
      if (
        !body ||
        !body.company ||
        !Array.isArray(body.dayBook) ||
        !Array.isArray(body.sales) ||
        !Array.isArray(body.purchases) ||
        !Array.isArray(body.salary) ||
        !Array.isArray(body.loans) ||
        !Array.isArray(body.cheques) ||
        !Array.isArray(body.expenses)
      ) {
        res.status(400).json({ error: 'Invalid workbook payload.' });
        return;
      }

      const arrBuffer = await buildFormattedExcelBuffer({
        company: body.company,
        dayBook: body.dayBook,
        sales: body.sales,
        purchases: body.purchases,
        salary: body.salary,
        staffList: Array.isArray(body.staffList) ? body.staffList : undefined,
        loans: body.loans,
        cheques: body.cheques,
        expenses: body.expenses,
        history: Array.isArray(body.history) ? body.history : [],
        currency: typeof body.currency === 'string' ? body.currency : body.company.currencySymbol || 'Rs.',
      });

      const baseName = (body.company.name || 'RSS_Account_Ledger')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const fileName = sanitizeFileName(
        `${baseName}_Accounts_${new Date().toISOString().slice(0, 10)}.xlsx`
      );

      pruneExportCache();
      const token = crypto.randomBytes(12).toString('hex');
      exportCache.set(token, {
        buffer: Buffer.from(arrBuffer),
        fileName,
        createdAt: Date.now(),
      });

      res.json({
        downloadUrl: `/api/download-excel/${token}`,
        fileName,
      });
    } catch (err) {
      console.error('Failed to prepare Excel export:', err);
      res.status(500).json({ error: 'Failed to generate Excel workbook.' });
    }
  });

  // Download a freshly prepared user workbook by token
  app.get('/api/download-excel/:token', async (req, res) => {
    pruneExportCache();
    const token = req.params.token;
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      res.status(400).json({ error: 'Invalid download token.' });
      return;
    }
    const cached = exportCache.get(token);
    if (!cached) {
      res.status(404).json({
        error: 'This Excel download link has expired. Please click Export .xlsx in the app to generate a fresh link.',
      });
      return;
    }
    sendExcelAttachment(res, cached.buffer, cached.fileName);
  });

  // Direct always-available download link for the formatted Excel workbook
  const serveStaticWorkbook = (
    _req: express.Request,
    res: express.Response
  ) => {
    const candidates = [
      path.resolve(APP_ROOT, 'public', DEFAULT_FILE_NAME),
      path.resolve(APP_ROOT, 'dist', DEFAULT_FILE_NAME),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        sendExcelAttachment(res, buffer, DEFAULT_FILE_NAME);
        return;
      }
    }
    res.status(404).json({ error: 'Excel workbook file not found.' });
  };

  app.get('/api/download-excel', serveStaticWorkbook);
  app.get(`/${DEFAULT_FILE_NAME}`, serveStaticWorkbook);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(APP_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

/**
 * Restore the authoritative RSS Account Ledger ecosystem snapshot from Neon before
 * exposing API routes. The local JSON file is only a fallback/cache because hosted
 * deployments can replace their filesystem between restarts.
 */
async function restoreRssCoreDbFromNeon(): Promise<void> {
  if (!neonPool) return;
  try {
    await neonReady;
    const result = await neonPool.query(
      "SELECT payload FROM rss_core_ecosystem_store WHERE id = 'main_ecosystem' LIMIT 1"
    );
    const row = result.rows[0] as { payload?: string } | undefined;
    if (row?.payload) {
      const parsed = JSON.parse(row.payload) as Partial<RssCoreDatabase>;
      if (
        parsed &&
        Array.isArray(parsed.users) &&
        parsed.workspaces &&
        typeof parsed.workspaces === 'object'
      ) {
        fs.mkdirSync(DATA_ROOT, { recursive: true });
        const tmpFile = `${RSS_CORE_DB_FILE}.restore.${process.pid}`;
        fs.writeFileSync(tmpFile, JSON.stringify({
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          users: parsed.users,
          workspaces: parsed.workspaces,
        }), 'utf-8');
        fs.renameSync(tmpFile, RSS_CORE_DB_FILE);
        console.log('Restored RSS Core accounts and ledger workspaces from Neon.');
      }
      return;
    }

    // First-ever Neon initialization: preserve a valid existing disk snapshot if present.
    if (fs.existsSync(RSS_CORE_DB_FILE)) {
      const localPayload = fs.readFileSync(RSS_CORE_DB_FILE, 'utf-8');
      JSON.parse(localPayload);
      await neonPool.query(
        "INSERT INTO rss_core_ecosystem_store (id, payload, updated_at) VALUES ('main_ecosystem', $1, CURRENT_TIMESTAMP) ON CONFLICT (id) DO NOTHING",
        [localPayload]
      );
      console.log('Seeded Neon from the existing local RSS Core database.');
    }
  } catch (err) {
    console.error('Neon restore failed:', err);
    // If Neon is configured, fail startup rather than silently serving an empty or
    // stale local-only account database that can lose writes on the next restart.
    throw err;
  }
}

async function bootstrapServer(): Promise<void> {
  await restoreRssCoreDbFromNeon();
  startServer();
}

void bootstrapServer();
