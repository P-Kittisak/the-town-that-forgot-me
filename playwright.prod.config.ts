import { defineConfig, devices } from '@playwright/test'

// ทดสอบฉบับ Production (โฟลเดอร์ dist) ที่เสิร์ฟจาก Path ย่อย ; ต้องรัน npm run build ก่อน
const BASE_PATH = '/games/town/'

export default defineConfig({
  testDir: './tests/prod',
  fullyParallel: true,
  reporter: 'list',
  workers: 2,
  use: {
    baseURL: `http://localhost:4173${BASE_PATH}`,
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'mobile-android', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-ios', use: { ...devices['iPhone 14'] } },
  ],
  webServer: {
    command: `node tools/serve-dist.mjs 4173 ${BASE_PATH}`,
    url: `http://localhost:4173${BASE_PATH}`,
    reuseExistingServer: true,
  },
})
