import { defineConfig } from '@playwright/test';

// Reliability checks against the built app (vite preview), as Edge on the PC would load it.
// Locally, PW_CHROMIUM can point at an installed Chromium; CI installs Playwright's own.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4199/Euly/',
    viewport: { width: 1300, height: 1000 },
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}
  },
  webServer: { command: 'pnpm exec vite preview --port 4199 --strictPort', url: 'http://localhost:4199/Euly/', reuseExistingServer: false, timeout: 60_000 }
});
