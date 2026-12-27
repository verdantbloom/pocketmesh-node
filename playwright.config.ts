import { defineConfig } from '@playwright/test';

const url = 'http://127.0.0.1:4183/some/folder/';

// Runs against the production build: `npm run build` first. Chromium means the installed Google Chrome.
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 2,
  forbidOnly: !!process.env.CI,
  use: { baseURL: url, viewport: { width: 1280, height: 800 } },
  webServer: { command: 'node tests/e2e/server.ts', url },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        channel: 'chrome',
        // Software WebGL, so the tests also run on machines without a GPU.
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],
});
