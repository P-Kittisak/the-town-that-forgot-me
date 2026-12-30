import type { WorldPosition } from '../../types/world'

export type FlagValue = boolean | number | string

export type QuestStatus = 'inactive' | 'active' | 'completed'

// ผลการตรวจสมมติฐานบนกระดานสืบสวน
export type Verdict = 'supported' | 'plausible' | 'unsupported' | 'contradicted'

export type QuestProgress = {
  status: 'active' | 'completed'
  // id ของเป้าหมายที่ทำสำเร็จแล้ว
  done: string[]
}

export type PuzzleProgress = {
  solved: boolean
  attempts: number
}

// สถานะทั้งหมดของการเล่น 1 รอบ ต้องแปลงเป็น JSON ได้ เพราะเป็นสิ่งที่ถูกบันทึกลง Save
export type GameState = {
  location: WorldPosition
  flags: Record<string, FlagValue>
  items: string[]
  quests: Record<string, QuestProgress>
  puzzles: Record<string, PuzzleProgress>
  hypotheses: Record<string, Verdict>
  // ตำแหน่งที่จะกลับไปเมื่อออกจาก Memory Fragment ; null = ไม่ได้อยู่ในความทรงจำ
  memoryReturn: WorldPosition | null
  playTimeMs: number
}

// เงื่อนไขที่เขียนในไฟล์ข้อมูล ใช้กับบทสนทนา ตัวเลือก เป้าหมายภารกิจ และสมมติฐาน
export type Condition =
  // ไม่ระบุอะไรเพิ่ม = Flag มีค่า ; equals = เท่ากับ ; atLeast / atMost = เทียบค่าตัวเลข (ไม่มีค่านับเป็น 0)
  | { flag: string; equals?: FlagValue; atLeast?: number; atMost?: number }
  | { hasItem: string }
  | { puzzleSolved: string }
  | { quest: string; status: QuestStatus }
  | { hypothesis: string; verdict: Verdict }
  | { not: Condition }
  | { all: Condition[] }
  | { any: Condition[] }

// ผลที่เกิดกับสถานะเกม เขียนในไฟล์ข้อมูลเช่นกัน
export type Effect =
  | { setFlag: string; value?: FlagValue }
  // บวกค่าตัวเลขของ Flag (ไม่ระบุ amount = 1) ใช้กับตัวแปรเนื้อเรื่อง เช่น truthLevel
  | { addFlag: string; amount?: number }
  | { giveItem: string }
  | { removeItem: string }
  | { startQuest: string }
  | { openPuzzle: string }
  | { startDialogue: string }
  | { playSound: string }
  | { showCard: string }
  | { travel: WorldPosition }
  | { enterMemory: string }
  // ออกจากความทรงจำ : กลับไปตำแหน่งก่อนเข้า หรือไปที่ to ถ้าระบุ
  | { leaveMemory: true; to?: WorldPosition }
  // เลือกฉากจบจากตัวแปรเนื้อเรื่องตอนนี้
  | { resolveEnding: true }

// เหตุการณ์ที่ระบบอื่น (UI, เสียง, Autosave) รับฟังได้
export type GameEvent =
  | { type: 'item-added'; itemId: string }
  | { type: 'quest-started'; questId: string }
  | { type: 'objective-completed'; questId: string; objectiveId: string }
  | { type: 'quest-completed'; questId: string }
  | { type: 'puzzle-solved'; puzzleId: string }
  | { type: 'open-puzzle'; puzzleId: string }
  | { type: 'start-dialogue'; conversationId: string }
  | { type: 'play-sound'; soundId: string }
  | { type: 'show-card'; cardId: string }
  | { type: 'travel'; position: WorldPosition }
  | { type: 'enter-memory'; memoryId: string }
  | { type: 'leave-memory'; to?: WorldPosition }
  | { type: 'ending-reached'; endingId: string }
  | { type: 'game-saved'; slotId: string; auto: boolean }
  | { type: 'game-loaded' }

export function createEmptyState(location: WorldPosition): GameState {
  return {
    location,
    flags: {},
    items: [],
    quests: {},
    puzzles: {},
    hypotheses: {},
    memoryReturn: null,
    playTimeMs: 0,
  }
}
