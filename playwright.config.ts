import { defineConfig, devices } from '@playwright/test'

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const liveMode = process.env.INVENTORY_TEST_LIVE === '1'
const baseURL = 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: liveMode ? '**/inventory-live.spec.ts' : ['**/inventory.spec.ts', '**/quotation.spec.ts', '**/dashboard.spec.ts'],
  fullyParallel: true,
  timeout: 90000,
  workers: 2,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    actionTimeout: 8000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
    env: { VITE_AUTH_USERNAME: 'playwright-test-user', VITE_AUTH_PASSWORD: 'playwright-test-password', VITE_INVENTORY_API_URL: '/inventory-api', VITE_INVENTORY_LIVE_UI: liveMode ? 'true' : 'false' },
  },
})
