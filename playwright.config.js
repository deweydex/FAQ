import { defineConfig, devices } from '@playwright/test';

// E2E suite: exercises the built dist/ (matching production, not the dev
// server) against a mocked GitHub API (see tests/e2e/githubMock.js) — no
// real token or repo needed. Phone-only checks (touch/keyboard feel,
// timers across a backgrounded tab) are out of scope here on purpose; see
// EXIT_TESTS.md for what stays manual and why.
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 }, // iPhone-class width — mobile-first per the plan
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional escape hatch for a machine with its own Chromium install
        // (rather than Playwright's managed download) — unset by default.
        ...(process.env.E2E_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } } : {}),
      },
    },
  ],
  webServer: {
    command: 'npm run build && node scripts/serve-dist.mjs',
    port: 4173,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
