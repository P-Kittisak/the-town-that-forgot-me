import type { Vec2 } from './movement'

export type Rect = { x: number; y: number; width: number; height: number }

export function rectContains(rect: Rect, point: Vec2): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  )
}

// ระยะจากจุดถึงขอบสี่เหลี่ยมที่ใกล้ที่สุด (อยู่ข้างในได้ 0)
export function distanceToRect(point: Vec2, rect: Rect): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width))
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height))
  return Math.hypot(dx, dy)
}

// วัตถุที่ใกล้จุดที่สุดภายในระยะ maxDistance ; ไม่มีคืน null
export function findNearest<T extends Rect>(
  point: Vec2,
  items: readonly T[],
  maxDistance: number,
): T | null {
  let nearest: T | null = null
  let nearestDistance = maxDistance
  for (const item of items) {
    const distance = distanceToRect(point, item)
    if (distance <= nearestDistance) {
      nearest = item
      nearestDistance = distance
    }
  }
  return nearest
}
