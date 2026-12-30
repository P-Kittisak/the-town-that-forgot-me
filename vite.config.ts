import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // ใช้ Path แบบสัมพัทธ์ทั้งหมด เกมจึงวางที่โฟลเดอร์ย่อยของเว็บไหนก็ได้ ไม่ต้องอยู่ที่ราก
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    // พอร์ตของเกมนี้เกมเดียว ไม่ใช้ 5173 ซึ่งเป็นค่าเริ่มของ Vite : เกมอื่นที่เปิดค้างไว้จะไม่ถูกเข้าใจผิดว่าเป็นเกมนี้
    port: 5183,
    strictPort: true,
    watch: {
      // ไฟล์ Test และผลการรันไม่ใช่ส่วนของเกม : แก้แล้วต้องไม่ทำให้หน้าเกมที่เปิดอยู่โหลดใหม่
      ignored: ['**/tests/**', '**/test-results/**', '**/playwright-report/**', '**/look/**', '**/look-v1/**', '**/art/**', '**/docs/**'],
    },
  },
  build: {
    // ตัวเกม (Phaser) ถูกแยกเป็นไฟล์ของตัวเองและโหลดหลังหน้าเมนูหลักขึ้นแล้ว จึงยอมให้ไฟล์นั้นใหญ่ได้
    chunkSizeWarningLimit: 1600,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
})
