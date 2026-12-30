import { describe, expect, it } from 'vitest'
import {
  facingFromMovement,
  facingVector,
  normalizeMovement,
} from '../../src/game/systems/movement'

describe('normalizeMovement', () => {
  it('เดินเฉียงมีความยาวเท่ากับเดินตรง', () => {
    const diagonal = normalizeMovement(1, 1)
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1)
  })

  it('คงค่าของจอยที่ดันไม่สุด', () => {
    expect(normalizeMovement(0.5, 0)).toEqual({ x: 0.5, y: 0 })
  })

  it('ตัดค่าที่เบากว่า Dead Zone ทิ้ง', () => {
    expect(normalizeMovement(0.1, 0.1)).toEqual({ x: 0, y: 0 })
  })
})

describe('facingFromMovement', () => {
  it('หันตามแกนที่เคลื่อนมากกว่า', () => {
    expect(facingFromMovement({ x: -1, y: 0.2 }, 'down')).toBe('left')
    expect(facingFromMovement({ x: 0.3, y: -1 }, 'down')).toBe('up')
    expect(facingFromMovement({ x: 1, y: 0 }, 'down')).toBe('right')
    expect(facingFromMovement({ x: 0, y: 1 }, 'up')).toBe('down')
  })

  it('หยุดเดินแล้วคงทิศเดิม', () => {
    expect(facingFromMovement({ x: 0, y: 0 }, 'left')).toBe('left')
  })
})

describe('facingVector', () => {
  it('คืนเวกเตอร์หนึ่งหน่วยตามทิศ', () => {
    expect(facingVector('up')).toEqual({ x: 0, y: -1 })
    expect(facingVector('right')).toEqual({ x: 1, y: 0 })
  })
})
