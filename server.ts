import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFormattedExcelBuffer } from './src/utils/excelExporter.ts';
import type { ExcelWorkbookData } from './src/utils/excelExporter.ts';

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

  // Prepare a validated JSON backup snapshot for reliable download
  app.post('/api/prepare-backup', (req, res) => {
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

  app.get('/api/download-backup/:token', (req, res) => {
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
  app.post('/api/prepare-pdf', (req, res) => {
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
  app.get('/api/download-pdf/:token', (req, res) => {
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
  app.get('/api/download-excel/:token', (req, res) => {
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

startServer();
