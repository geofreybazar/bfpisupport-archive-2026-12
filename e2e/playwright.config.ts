import { defineConfig, devices } from '@playwright/test';

// Runs against the built app (one process serving API + SPA), as in production.
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  // One shared database and seeded accounts: run one test at a time.
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Requester flows must work fully on a 390 px phone (FR-081).
    {
      name: 'mobile-390',
      use: {
        ...devices['iPhone 13'],
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    // Seed first (resets seeded accounts, lifts the hourly ticket limit), so the server starts fresh.
    command: 'cd backend && node dist/cli/seed.js --e2e && cd .. && npm run start:prod -w backend',
    cwd: '..',
    url: 'http://localhost:3000/api/v1/health',
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
    // The SPA and API share this origin in production, so CSRF origin checks must match it.
    // NODE_ENV=test skips IP throttling (covered by its own API test) and keeps account mail in memory.
    env: { APP_ORIGIN: 'http://localhost:3000', JOBS_DISABLED: '1', NODE_ENV: 'test' },
  },
});
