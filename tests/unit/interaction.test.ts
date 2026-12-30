import { describe, expect, it } from 'vitest'
import { distanceToRect, findNearest, rectContains } from '../../src/game/systems/interaction'

const board = { x: 100, y: 100, width: 16, height: 16, name: 'board' }
const bench = { x: 140, y: 100, width: 32, height: 16, name: 'bench' }

describe('rectContains', () => {
  it('นับขอบซ้ายบน ไม่นับขอบขวาล่าง', () => {
    expect(rectContains(board, { x: 100, y: 100 })).toBe(true)
    expect(rectContains(board, { x: 116, y: 100 })).toBe(false)
  })
})

describe('distanceToRect', () => {
  it('อยู่ข้างในได้ 0', () => {
    expect(distanceToRect({ x: 108, y: 108 }, board)).toBe(0)
  })

  it('อยู่ข้างนอกวัดถึงขอบที่ใกล้ที่สุด', () => {
    expect(distanceToRect({ x: 108, y: 90 }, board)).toBe(10)
    expect(distanceToRect({ x: 97, y: 96 }, board)).toBe(5)
  })
})

describe('findNearest', () => {
  it('เลือกวัตถุที่ใกล้ที่สุดในระยะ', () => {
    expect(findNearest({ x: 120, y: 108 }, [board, bench], 12)?.name).toBe('board')
    expect(findNearest({ x: 135, y: 108 }, [board, bench], 12)?.name).toBe('bench')
  })

  it('ไม่มีวัตถุในระยะคืน null', () => {
    expect(findNearest({ x: 108, y: 60 }, [board, bench], 12)).toBeNull()
  })
})
