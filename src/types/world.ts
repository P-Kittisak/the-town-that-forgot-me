export type Facing = 'down' | 'left' | 'right' | 'up'

// ตำแหน่งของผู้เล่นในโลก : ระบุพิกัด (x, y) หรือชื่อจุดเกิดในแผนที่ก็ได้ ถ้ามีพิกัดจะใช้พิกัดก่อน
export type WorldPosition = {
  mapId: string
  spawnId?: string
  x?: number
  y?: number
  facing?: Facing
}
