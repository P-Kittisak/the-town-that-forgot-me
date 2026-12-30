import type { Condition } from '../../engine/state/types'
import type { Rect } from '../systems/interaction'
import type { Facing } from '../systems/movement'

// วัตถุใน Object Layer ของ Tiled แบ่งตามช่อง Class (type):
//   spawn    จุดเกิด             Property: facing
//   interact วัตถุที่ตรวจสอบได้     Property: dialogue (id ของบทสนทนา)
//   exit     ทางออกไปแผนที่อื่น     Property: targetMap, targetSpawn ; requires, lockedDialogue (ไม่บังคับ)
//            targetMap = "@return" คือทางออกจาก Memory Fragment กลับไปตำแหน่งเดิม
//   npc      ตัวละครหรือสิ่งกีดขวาง  Property: sprite, dialogue ; facing, visibleWhen (ไม่บังคับ)
//
// requires และ visibleWhen เป็นเงื่อนไขรูปแบบเดียวกับในไฟล์ข้อมูลเกม เขียนเป็นข้อความ JSON
// เช่น {"flag":"chapter1.started"}

// ค่าของ targetMap สำหรับทางออกที่พากลับไปตำแหน่งก่อนเข้า Memory Fragment
export const RETURN_TARGET = '@return'

export type Spawn = { name: string; x: number; y: number; facing: Facing }
export type Interactable = Rect & { name: string; dialogue: string }
export type Exit = Rect & {
  name: string
  targetMap: string
  targetSpawn: string
  // ผ่านได้เมื่อเงื่อนไขนี้เป็นจริง (ไม่ระบุ = ผ่านได้เสมอ)
  requires?: Condition
  // บทสนทนาที่เริ่มเมื่อผู้เล่นเดินเข้ามาแต่ยังผ่านไม่ได้
  lockedDialogue?: string
}
export type Npc = {
  name: string
  // ตำแหน่งเท้า (จุดกลางของ Tile ที่ยืน)
  x: number
  y: number
  sprite: string
  facing: Facing
  dialogue: string
  // ปรากฏเมื่อเงื่อนไขนี้เป็นจริง (ไม่ระบุ = ปรากฏเสมอ)
  visibleWhen?: Condition
}

export type MapObjects = {
  spawns: Record<string, Spawn>
  interactables: Interactable[]
  exits: Exit[]
  npcs: Npc[]
}

export type RawMapObject = {
  name?: string
  type?: string
  x?: number
  y?: number
  width?: number
  height?: number
  properties?: unknown
}

const FACINGS: readonly string[] = ['down', 'left', 'right', 'up']

// Tiled เก็บ Property เป็น Array ของ { name, value } ; รุ่นเก่าเก็บเป็น Object
function readProperties(raw: unknown): Record<string, unknown> {
  if (Array.isArray(raw)) {
    const result: Record<string, unknown> = {}
    for (const entry of raw as { name?: unknown; value?: unknown }[]) {
      if (typeof entry?.name === 'string') result[entry.name] = entry.value
    }
    return result
  }
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  return {}
}

function requireString(properties: Record<string, unknown>, key: string, where: string): string {
  const value = properties[key]
  if (typeof value !== 'string' || value === '') {
    throw new Error(`วัตถุ "${where}" ในแผนที่ไม่มี Property "${key}"`)
  }
  return value
}

function optionalString(properties: Record<string, unknown>, key: string): string | undefined {
  const value = properties[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

function readFacing(properties: Record<string, unknown>): Facing {
  const facing = properties.facing
  return typeof facing === 'string' && FACINGS.includes(facing) ? (facing as Facing) : 'down'
}

// อ่านเงื่อนไขที่เขียนเป็นข้อความ JSON ; ไม่ระบุคืน undefined
function readCondition(
  properties: Record<string, unknown>,
  key: string,
  where: string,
): Condition | undefined {
  const text = optionalString(properties, key)
  if (text === undefined) return undefined
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error()
    return parsed as Condition
  } catch {
    throw new Error(`วัตถุ "${where}" ในแผนที่ : Property "${key}" ไม่ใช่เงื่อนไขแบบ JSON ที่ถูกต้อง`)
  }
}

export function parseMapObjects(objects: readonly RawMapObject[]): MapObjects {
  const result: MapObjects = { spawns: {}, interactables: [], exits: [], npcs: [] }

  for (const object of objects) {
    const name = object.name ?? ''
    const properties = readProperties(object.properties)
    const rect: Rect = {
      x: object.x ?? 0,
      y: object.y ?? 0,
      width: object.width ?? 0,
      height: object.height ?? 0,
    }

    switch (object.type) {
      case 'spawn':
        if (!name) throw new Error('จุดเกิดในแผนที่ต้องมีชื่อ')
        result.spawns[name] = { name, x: rect.x, y: rect.y, facing: readFacing(properties) }
        break
      case 'interact':
        result.interactables.push({
          ...rect,
          name,
          dialogue: requireString(properties, 'dialogue', name),
        })
        break
      case 'exit':
        result.exits.push({
          ...rect,
          name,
          targetMap: requireString(properties, 'targetMap', name),
          targetSpawn: requireString(properties, 'targetSpawn', name),
          requires: readCondition(properties, 'requires', name),
          lockedDialogue: optionalString(properties, 'lockedDialogue'),
        })
        break
      case 'npc':
        result.npcs.push({
          name,
          x: rect.x,
          y: rect.y,
          sprite: requireString(properties, 'sprite', name),
          facing: readFacing(properties),
          dialogue: requireString(properties, 'dialogue', name),
          visibleWhen: readCondition(properties, 'visibleWhen', name),
        })
        break
      default:
        break
    }
  }

  return result
}
