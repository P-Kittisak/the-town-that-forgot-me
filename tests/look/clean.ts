import { rmSync } from 'node:fs'

// ล้างภาพของรอบก่อนครั้งเดียวก่อนเริ่มถ่าย : ถ้ารอบนี้ล้มกลางทาง จะไม่มีภาพเก่าเหลือให้เข้าใจผิดว่าเป็นของรอบนี้
export default function clean() {
  rmSync('look', { recursive: true, force: true })
}
