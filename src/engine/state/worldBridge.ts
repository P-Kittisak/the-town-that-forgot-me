import type { WorldPosition } from '../../types/world'

// ช่องทางให้ระบบนอกฉากเกม (Save / Load) ถามตำแหน่งผู้เล่น และสั่งย้ายผู้เล่นได้
// ฉากเกมที่กำลังทำงานเป็นผู้ลงทะเบียน ; ยังไม่มีฉาก (เช่น อยู่หน้าเมนูหลัก) จะเป็น null
export type World = {
  getPosition: () => WorldPosition
  travel: (position: WorldPosition) => void
  // นำเวลาเล่นที่ฉากเกมนับค้างไว้ไปบวกเข้าสถานะเกม (เรียกก่อนบันทึก)
  flushPlayTime: () => void
}

let world: World | null = null

export function registerWorld(next: World | null): void {
  world = next
}

export function getWorld(): World | null {
  return world
}
