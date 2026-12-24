// Pictures of the user guide: `OCS_GUIDE=1 npx playwright test -c guide` in tools/e2e writes docs/guide/img/*.jpg.
import { defineConfig, devices } from '@playwright/test';
import { WEB_PORT } from '../playwright.config.ts';

export default defineConfig({
  testDir: '.',
  globalSetup: '../global-setup.ts',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1360, height: 850 },
    baseURL: `http://localhost:${String(WEB_PORT)}`,
    trace: 'off',
  },
});
