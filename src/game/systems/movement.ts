import type { Facing } from '../../types/world'

export type { Facing }
export type Vec2 = { x: number; y: number }

export const ZERO: Vec2 = { x: 0, y: 0 }

// ทำให้ความยาวของทิศไม่เกิน 1 (เดินเฉียงไม่เร็วกว่าเดินตรง) และตัดค่าที่เบากว่า deadZone ทิ้ง
export function normalizeMovement(x: number, y: number, deadZone = 0.2): Vec2 {
  const length = Math.hypot(x, y)
  if (length < deadZone) return ZERO
  if (length <= 1) return { x, y }
  return { x: x / length, y: y / length }
}

// ทิศที่หันตามแกนที่เคลื่อนมากกว่า ; ไม่เคลื่อนให้คงทิศเดิม
export function facingFromMovement(movement: Vec2, current: Facing): Facing {
  if (movement.x === 0 && movement.y === 0) return current
  if (Math.abs(movement.x) > Math.abs(movement.y)) return movement.x < 0 ? 'left' : 'right'
  return movement.y < 0 ? 'up' : 'down'
}

export function facingVector(facing: Facing): Vec2 {
  switch (facing) {
    case 'left':
      return { x: -1, y: 0 }
    case 'right':
      return { x: 1, y: 0 }
    case 'up':
      return { x: 0, y: -1 }
    case 'down':
      return { x: 0, y: 1 }
  }
}
