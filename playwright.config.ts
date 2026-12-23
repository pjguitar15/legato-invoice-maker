import { defineConfig, devices } from '@playwright/test'

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const liveMode = process.env.INVENTORY_TEST_LIVE === '1'
const port = process.env.PLAYWRIGHT_TEST_PORT || '4173'
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: process.env.PLAYWRIGHT_TEST_PORT ? 'test-results-' + port : 'test-results',
  testMatch: liveMode ? '**/inventory-live.spec.ts' : ['**/inventory.spec.ts', '**/quotation.spec.ts', '**/dashboard.spec.ts', '**/auth.spec.ts'],
  fullyParallel: true,
  timeout: 120000,
  expect: { timeout: 12000 },
  workers: 2,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: process.env.PLAYWRIGHT_TEST_PORT ? 'playwright-report-' + port : 'playwright-report' }]],
  use: {
    baseURL,
    actionTimeout: 15000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port ' + port + ' --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
    env: { VITE_INVENTORY_API_URL: '/inventory-api', VITE_INVENTORY_LIVE_UI: liveMode ? 'true' : 'false' },
  },
})
