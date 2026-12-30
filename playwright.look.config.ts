import { defineConfig, devices } from '@playwright/test'

// ถ่ายทุกหน้าจอของเกมเก็บเป็นภาพในโฟลเดอร์ look/ (npm run look) ให้คนเปิดดูก่อนบอกว่างานเสร็จ
export default defineConfig({
  testDir: './tests/look',
  globalSetup: './tests/look/clean.ts',
  workers: 1,
  reporter: 'list',
  timeout: 240_000,
  use: {
    baseURL: 'http://localhost:5183',
  },
  projects: [{ name: 'look', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5183',
    reuseExistingServer: true,
  },
})
