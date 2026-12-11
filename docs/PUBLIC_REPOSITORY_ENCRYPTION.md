# Public Repository Source Encryption — RSS Account Ledger

## Goal and online-service safety

The Git repository remains **public**. Source files that are encrypted with AES-256-GCM are opaque to repository visitors who do not possess the key. The live Ledger still runs online through its Cloudflare Worker and its configured Neon database. Encryption applies to repository storage; the deployed browser JavaScript is necessarily readable by website visitors.

**Do not encrypt production secrets into the repository.** Keep Cloudflare API tokens, Neon connection strings, and the source encryption key in GitHub Actions Secrets / Cloudflare secrets only.

## Key setup (one time)

Generate a fresh 32-byte key locally (do not share it in chat or commit it):
```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```
In GitHub repository Settings → Secrets and variables → Actions → New repository secret, create:
- Name: `RSS_LEDGER_SOURCE_KEY`
- Value: the generated base64 key

Store a separate secure offline copy of the key in a password manager. If the key is lost, encrypted source files cannot be recovered. Do not use this key for database encryption or user backup encryption.

## Encrypting source paths

From a local trusted clone, after the key is set in your shell environment:
```sh
export RSS_LEDGER_SOURCE_KEY='<base64 key>'
node scripts/encrypt-source.mjs src server.ts worker.js electron.cjs preload.cjs vite.config.ts index.html
``
The command removes selected plaintext originals and stores encrypted payloads under `.rss-encrypted/`. It encrypts file contents and the path index using AES-256-GCM; encrypted payload filenames are SHA-256 hashes of paths. Review the resulting git diff carefully before committing. Add further source paths explicitly when needed. This script is an operator tool; do not execute it in CI.

## Build/deploy pipeline

The repository's web build and Windows desktop workflows contain a pre-build decryption step. If `.rss-encrypted/index.enc` exists, the step restores protected files using the `RSS_LEDGER_SOURCE_KEY` secret. Until the encrypted bundle is added, the step safely skips and existing source files build as before.

**Operational caution:** Once encrypted source is committed, workflows require the secret to be present for the web deployment and Windows build. GitHub pull-request builds from forks do not receive repository secrets, which is expected. Avoid deploying encrypted-only source to Cloudflare without first verifying a successful authenticated build.

## Security limitations

- Public Git history can retain older plaintext versions. Encrypting the current tree does **not** erase prior commits, forks, caches, or cloned copies. If plaintext was already public, consider rotating any exposed credentials and separately rewriting Git history only after a deliberate backup and impact review.
- A successful online deployment includes browser-delivered bundles that users can inspect. This design protects source-at-rest in Git; it is not a way to conceal client-side code from the public.
- Do not commit the key, key file, unencrypted sensitive datasets, or generated build artifacts.
