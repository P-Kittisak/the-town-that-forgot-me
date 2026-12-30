import type { Facing, WorldPosition } from '../../types/world'
import type { GameState, PuzzleProgress, QuestProgress, Verdict } from '../state/types'

// เพิ่มเลขนี้เมื่อรูปแบบ Save เปลี่ยนแบบที่ของเก่าอ่านตรงๆ ไม่ได้ แล้วเพิ่มตัวแปลงใน MIGRATIONS
export const SAVE_VERSION = 1

export type SaveData = {
  version: number
  // เวลาที่บันทึก (มิลลิวินาทีแบบ Unix)
  savedAt: number
  state: GameState
}

export class SaveError extends Error {}

type Raw = Record<string, unknown>

// ตัวแปลง Save จากเวอร์ชัน N เป็น N + 1 ; Key คือเวอร์ชันต้นทาง
const MIGRATIONS: Record<number, (save: Raw) => Raw> = {}

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const FACINGS: readonly string[] = ['down', 'left', 'right', 'up']
const VERDICTS: readonly string[] = ['supported', 'plausible', 'unsupported', 'contradicted']

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

function readLocation(raw: unknown): WorldPosition {
  const location = readOptionalLocation(raw)
  if (!location) throw new SaveError('Save ไม่มีตำแหน่งของผู้เล่น')
  return location
}

function readOptionalLocation(raw: unknown): WorldPosition | null {
  if (!isObject(raw) || typeof raw.mapId !== 'string' || raw.mapId === '') return null
  const facing = typeof raw.facing === 'string' && FACINGS.includes(raw.facing) ? raw.facing : undefined
  return {
    mapId: raw.mapId,
    spawnId: typeof raw.spawnId === 'string' ? raw.spawnId : undefined,
    x: finite(raw.x),
    y: finite(raw.y),
    facing: facing as Facing | undefined,
  }
}

// อ่านสถานะเกมจากข้อมูลดิบ ช่องที่ขาดหรือผิดรูปแบบใช้ค่าว่างแทน
// Save เก่าจึงยังโหลดได้เมื่อเกมรุ่นใหม่เพิ่มช่องข้อมูล
function readState(raw: unknown): GameState {
  if (!isObject(raw)) throw new SaveError('Save ไม่มีสถานะเกม')

  const flags: GameState['flags'] = {}
  if (isObject(raw.flags)) {
    for (const [key, value] of Object.entries(raw.flags)) {
      if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
        flags[key] = value
      }
    }
  }

  const quests: Record<string, QuestProgress> = {}
  if (isObject(raw.quests)) {
    for (const [key, value] of Object.entries(raw.quests)) {
      if (!isObject(value)) continue
      quests[key] = {
        status: value.status === 'completed' ? 'completed' : 'active',
        done: stringList(value.done),
      }
    }
  }

  const puzzles: Record<string, PuzzleProgress> = {}
  if (isObject(raw.puzzles)) {
    for (const [key, value] of Object.entries(raw.puzzles)) {
      if (!isObject(value)) continue
      puzzles[key] = { solved: value.solved === true, attempts: finite(value.attempts) ?? 0 }
    }
  }

  const hypotheses: Record<string, Verdict> = {}
  if (isObject(raw.hypotheses)) {
    for (const [key, value] of Object.entries(raw.hypotheses)) {
      if (typeof value === 'string' && VERDICTS.includes(value)) hypotheses[key] = value as Verdict
    }
  }

  return {
    location: readLocation(raw.location),
    flags,
    items: stringList(raw.items),
    quests,
    puzzles,
    hypotheses,
    memoryReturn: readOptionalLocation(raw.memoryReturn),
    playTimeMs: finite(raw.playTimeMs) ?? 0,
  }
}

export function createSave(state: GameState, savedAt: number): SaveData {
  return { version: SAVE_VERSION, savedAt, state }
}

// ตรวจและแปลงข้อมูลดิบที่อ่านจากที่เก็บให้เป็น Save ของเวอร์ชันปัจจุบัน ; ใช้ไม่ได้จะโยน SaveError
export function parseSave(raw: unknown): SaveData {
  if (!isObject(raw)) throw new SaveError('ข้อมูล Save เสียหาย')

  let current = raw
  let version = finite(current.version)
  if (version === undefined || version < 1) throw new SaveError('ข้อมูล Save ไม่มีเลขเวอร์ชัน')
  if (version > SAVE_VERSION) throw new SaveError('Save นี้มาจากเกมรุ่นที่ใหม่กว่า')

  while (version < SAVE_VERSION) {
    const migrate = MIGRATIONS[version]
    if (!migrate) throw new SaveError(`ไม่มีตัวแปลง Save จากเวอร์ชัน ${version}`)
    current = migrate(current)
    version += 1
  }

  return {
    version: SAVE_VERSION,
    savedAt: finite(current.savedAt) ?? 0,
    state: readState(current.state),
  }
}
