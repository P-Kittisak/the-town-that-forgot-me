import type { Vec2 } from './movement'

// สถานะปุ่มบนจอสัมผัส : ฝั่ง React เขียน ฝั่ง Phaser อ่าน
const state = { x: 0, y: 0, interactQueued: false }

export const virtualInput = {
  setMove(x: number, y: number): void {
    state.x = x
    state.y = y
  },
  clearMove(): void {
    state.x = 0
    state.y = 0
  },
  getMove(): Vec2 {
    return { x: state.x, y: state.y }
  },
  pressInteract(): void {
    state.interactQueued = true
  },
  // คืน true ครั้งเดียวต่อการกด 1 ครั้ง
  consumeInteract(): boolean {
    const queued = state.interactQueued
    state.interactQueued = false
    return queued
  },
  reset(): void {
    state.x = 0
    state.y = 0
    state.interactQueued = false
  },
}
