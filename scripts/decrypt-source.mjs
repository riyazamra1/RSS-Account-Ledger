/** Restore AES-256-GCM source files encrypted by scripts/encrypt-source.mjs. */
import { createDecipheriv } from "node:crypto";
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { dirname, resolve, relative, isAbsolute, sep } from "node:path";

const root = resolve(process.cwd());
const encryptedRoot = resolve(root, ".rss-encrypted");
try { await access(resolve(encryptedRoot, "index.enc")); }
catch {
  console.log("No encrypted source bundle found; working tree is already in plaintext build form.");
  process.exit(0);
}
const key = Buffer.from(process.env.RSS_LEDGER_SOURCE_KEY ?? "", "base64");
if (key.length !== 32) {
  console.error("Encrypted Ledger sources detected, but RSS_LEDGER_SOURCE_KEY is missing or invalid. Configure this GitHub Actions secret.");
  process.exit(1);
}
const envelope = JSON.parse(await readFile(resolve(encryptedRoot, "index.enc"), "utf8"));
const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(envelope.iv, "base64"));
decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
const indexBytes = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
const index = JSON.parse(indexBytes.toString("utf8"));
if (index.version !== 1 || index.algorithm !== "AES-256-GCM" || !Array.isArray(index.entries)) {
  throw new Error("Encrypted source index has unsupported format.");
}
for (const entry of index.entries) {
  if (typeof entry.path !== "string" || typeof entry.blob !== "string" ||
      entry.blob.includes("/") || entry.blob.includes("\\") || entry.blob === "." || entry.blob === "..") {
    throw new Error("Encrypted index contains an invalid path or blob name.");
  }
  const output = resolve(root, entry.path);
  const relativeOutput = relative(root, output);
  if (!relativeOutput || relativeOutput.startsWith(".." + sep) || relativeOutput === ".." || isAbsolute(relativeOutput)) {
    throw new Error("Encrypted index contains a path outside repository root.");
  }
  const ciphertext = await readFile(resolve(encryptedRoot, entry.blob));
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(entry.iv, "base64"));
  decipher.setAAD(Buffer.from(entry.path, "utf8"));
  decipher.setAuthTag(Buffer.from(entry.tag, "base64"));
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, plaintext);
}
console.log(`Decrypted ${index.entries.length} source file(s) for the build.`);
