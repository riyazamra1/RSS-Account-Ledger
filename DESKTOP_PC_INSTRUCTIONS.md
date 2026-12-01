# RSS Account Ledger — Windows Desktop (.exe) Guide

This application is packaged for standalone Windows PC execution (no Node.js required on the target PC once built).

## How to Build & Run RSS Account Ledger (.exe):

1. **Build Windows Installer & Portable `.exe`**:
   ```bash
   npm install
   npm run desktop:build
   ```
   This generates the Windows NSIS Setup Installer and Portable `.exe` inside the `release/` folder.

2. **Seamless In-Place Updates**:
   - Future versions built with an incremented `version` in `package.json` install in-place without uninstalling or removing your saved ledger data.

3. **Run in Local Desktop Window (Development)**:
   ```bash
   npm run desktop
   ```
