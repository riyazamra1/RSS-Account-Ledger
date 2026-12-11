#!/usr/bin/env node
/**
 * Encrypt Ledger repository files for storage in a public Git repository.
 * Uses Node's built-in AES-256-GCM. Never commit RSS_LEDGER_SOURCE_KEY.
 *
 * Usage:
 *   RSS_LEDGER_SOURCE_KEY=<base64-32-byte-key> node scripts/encrypt-source.mjs --all-tracked
 *   RSS_LEDGER_SOURCE_KEY=<base64-32-byte-key> node scripts/encrypt-source.mjs src server.ts
 *
 * GitHub Actions workflows and the scripts needed to decrypt/build are intentionally
 * left readable because GitHub must parse workflows and the runner needs the decryptor.
 */
import { createCipheriv, randomBytes, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir, rm, lstat, readdir } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";

const keyText = process.env.RSS_LEDGER_SOURCE_KEY ?? "";
const key = Buffer.from(keyText, "base64");
if (key.length !== 32) {
  console.error("RSS_LEDGER_SOURCE_KEY must be a base64-encoded 32-byte AES key.");
  process.exit(1);
}
const root = resolve(process.cwd());
const encryptedRoot = resolve(root, ".rss-encrypted");
const protectedRoots = new Set([".git", ".github", "scripts", ".rss-encrypted", "node_modules"]);
const args = process.argv.slice(2);
if (!args.length) {
  console.error("Pass --all-tracked or one or more source paths/directories.");
  process.exit(1);
}
let requested;
if (args.length === 1 && args[0] === "--all-tracked") {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root }).toString("utf8");
  requested = tracked.split("\0").filter(Boolean).filter(path => {
    const first = path.split("/")[0];
    return !protectedRoots.has(first);
  });
  if (!requested.length) throw new Error("No eligible tracked repository files found.");
} else {
  if (args.includes("--all-tracked")) throw new Error("--all-tracked must be used by itself.");
  requested = args;
}

const files = [];
async function collect(path) {
  const absolute = resolve(root, path);
  const rel = relative(root, absolute);
  if (rel.startsWith(".." + sep) || rel === ".." || !rel) throw new Error("Path escapes repository root or points to repository root.");
  const first = rel.split(sep)[0];
  if (protectedRoots.has(first)) throw new Error(`Refusing to encrypt protected infrastructure path: ${path}`);
  const info = await lstat(absolute);
  if (info.isSymbolicLink()) throw new Error(`Refusing to follow symlink: ${path}`);
  if (info.isDirectory()) {
    for (const name of await readdir(absolute)) await collect(resolve(absolute, name));
  } else if (info.isFile()) {
    files.push(absolute);
  }
}
for (const item of requested) await collect(item);
if (!files.length) throw new Error("No regular files found to encrypt.");

const entries = [];
await mkdir(encryptedRoot, { recursive: true });
for (const file of [...new Set(files)].sort()) {
  const rel = relative(root, file).split(sep).join("/");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(rel, "utf8"));
  const encrypted = Buffer.concat([cipher.update(await readFile(file)), cipher.final()]);
  const tag = cipher.getAuthTag();
  const blobName = createHash("sha256").update(rel).digest("hex") + ".enc";
  await writeFile(resolve(encryptedRoot, blobName), encrypted);
  entries.push({ path: rel, blob: blobName, iv: iv.toString("base64"), tag: tag.toString("base64") });
}
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const indexPlain = Buffer.from(JSON.stringify({ version: 1, algorithm: "AES-256-GCM", entries }));
const indexEncrypted = Buffer.concat([cipher.update(indexPlain), cipher.final()]);
await writeFile(resolve(encryptedRoot, "index.enc"), JSON.stringify({
  iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: indexEncrypted.toString("base64")
}));
for (const file of files) await rm(file, { force: true });
console.log(`Encrypted ${entries.length} tracked/project file(s) into .rss-encrypted/. Plaintext originals removed.`);
