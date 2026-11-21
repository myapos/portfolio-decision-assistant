import { defineConfig, devices } from '@playwright/test';

const baseURL = 'https://portfolio-assistant.test:5174';
const slowMo = Number(process.env.PDA_E2E_SLOW_MO ?? 0);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: 'html',
  use: {
    baseURL,
    ignoreHTTPSErrors: true,
    trace: 'on-first-retry',
    ...(slowMo > 0 ? { launchOptions: { slowMo } } : {}),
  },
  webServer: {
    command: 'npm run dev:web:e2e',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 120_000,
    url: baseURL,
  },
  projects: [
    {
      name: 'public',
      testMatch: /public\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'authenticated',
      testMatch: /authenticated\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
