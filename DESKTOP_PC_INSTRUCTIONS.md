# I & J Distributors Accounting Suite - PC Desktop (.exe) Guide

This application is fully prepared for standalone PC desktop execution.

## How to Run as Desktop Software (.exe):

1. **Prerequisites on your PC**:
   - Install [Node.js](https://nodejs.org/) (LTS version recommended).

2. **Setup Project Locally**:
   - Download or clone the project folder onto your PC.
   - Open terminal/command prompt in the project root directory.
   - Run `npm install` to install all dependencies.

3. **Run in Desktop Window**:
   - Run `npm run desktop` to launch the application directly inside a standalone desktop window powered by Electron.

4. **Build Windows .exe Installer & Portable App**:
   - Run `npm run desktop:build`
   - This will generate the Windows installer and portable `.exe` file inside the `release/` directory.
