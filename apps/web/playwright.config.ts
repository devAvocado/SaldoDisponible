import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.mjs',
  workers: 1,
  use: {
    baseURL: 'http://localhost:4200',
  },
  webServer: {
    command: 'pnpm start',
    port: 4200,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});