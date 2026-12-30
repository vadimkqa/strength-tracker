import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  workers: 1,
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/strength-tracker/',
    reuseExistingServer: true,
    timeout: 15000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'),
      args: ['--no-sandbox'],
    },
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    // Most tests cover the original built-in program, so they start past the setup screen.
    // tests/setup.spec.ts opens the app the way a new user does.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://127.0.0.1:4173',
          localStorage: [{ name: 'strength-tracker-skip-setup', value: '1' }],
        },
      ],
    },
  },
  reporter: 'list',
});
