import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.PORT ?? '8808';
const MODE = process.env.APP_MODE ?? 'hardened';
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

export default defineConfig({
  testDir: './tests',
  outputDir: 'reports/test-artifacts',           // traces / screenshots / videos of failures land here
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/playwright-html', open: 'never' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['json', { outputFile: 'reports/playwright.json' }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'api', testMatch: /.*\.api\.spec\.ts/ },
    { name: 'ui', testMatch: /.*\.ui\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `${PYTHON} app/server.py`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    env: { APP_MODE: MODE, PORT },
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
