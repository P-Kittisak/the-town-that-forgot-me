import type { WorldPosition } from '../../types/world'
import type { Condition, Effect } from '../state/types'

// ช่องที่เป็นข้อความ (name, title, text ฯลฯ) เก็บเป็น Key ของไฟล์แปลภาษา

export const ITEM_CATEGORIES = ['evidence', 'key', 'document', 'memory'] as const
export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

export type ItemDef = {
  id: string
  category: ItemCategory
  name: string
  description: string
}

export type ObjectiveDef = {
  id: string
  text: string
  // เป้าหมายสำเร็จเองเมื่อเงื่อนไขนี้เป็นจริง
  completeWhen: Condition
  // ซ่อนเป้าหมายไว้จนกว่าเงื่อนไขนี้จะเป็นจริง (ไม่ระบุ = แสดงตั้งแต่แรก)
  visibleWhen?: Condition
}

export type QuestDef = {
  id: string
  title: string
  description: string
  objectives: ObjectiveDef[]
  onComplete?: Effect[]
}

// ปริศนาแบบใส่รหัสตัวเลข ; ประเภทอื่นเพิ่มได้โดยเพิ่ม type ใหม่ใน PuzzleDef
export type CodePuzzleDef = {
  id: string
  type: 'code'
  title: string
  instructions: string
  // id ของไอเทมที่เป็นเบาะแสของปริศนานี้
  clues: string[]
  length: number
  solution: string
  failText: string
  onSolve: Effect[]
}

// ปริศนาแบบเรียงลำดับ : ผู้เล่นสลับแผ่นให้ได้ลำดับที่ถูก
export type SequencePuzzleDef = {
  id: string
  type: 'sequence'
  title: string
  instructions: string
  clues: string[]
  // แผ่นทั้งหมดตามลำดับที่แสดงตอนเริ่ม
  items: { id: string; label: string }[]
  // id ของแผ่นตามลำดับที่ถูกต้อง
  solution: string[]
  failText: string
  onSolve: Effect[]
}

export type PuzzleDef = CodePuzzleDef | SequencePuzzleDef

// ฉากเต็มจอสำหรับเปิดและจบ Chapter
export type CardDef = {
  id: string
  // title = ฉากเปิด (กดเพื่อไปต่อ) ; ending = จบ Chapter (สรุปการเล่น เล่นต่อหรือกลับเมนูหลัก)
  // finale = ฉากจบของเกม (สรุปการเล่น กลับเมนูหลักอย่างเดียว)
  kind: 'title' | 'ending' | 'finale'
  heading: string
  title: string
  subtitle?: string
  lines?: string[]
  onDismiss?: Effect[]
}

// Memory Fragment : พื้นที่ความทรงจำที่ผู้เล่นเข้าไปเดินได้ แล้วกลับมาที่เดิมเมื่อออก
export type MemoryDef = {
  id: string
  mapId: string
  spawnId: string
}

// ฉากจบของเกม : ตอนจบเกมจะใช้ฉากจบแรกในรายการที่เงื่อนไขเป็นจริง
export type EndingDef = {
  id: string
  // ชื่อฉากจบ (Key คำแปล) ใช้ในรายการฉากจบที่พบ
  name: string
  card: string
  requires?: Condition
}

export type HypothesisDef = {
  id: string
  statement: string
  availableWhen?: Condition
  // หลักฐานที่สนับสนุน : เลือกครบ = มีหลักฐานสนับสนุน, เลือกบางชิ้น = เป็นไปได้แต่ยังขาดหลักฐาน
  supporting: string[]
  // หลักฐานที่ขัดกับสมมติฐาน
  contradicting?: string[]
  // ข้อความตอบกลับของแต่ละผล (ไม่ระบุใช้ข้อความกลาง)
  feedback: Partial<Record<'supported' | 'plausible' | 'unsupported' | 'contradicted', string>>
}

export type NewGameDef = {
  location: WorldPosition
  effects: Effect[]
}

export type GameContent = {
  newGame: NewGameDef
  items: ItemDef[]
  quests: QuestDef[]
  puzzles: PuzzleDef[]
  hypotheses: HypothesisDef[]
  cards: CardDef[]
  memories: MemoryDef[]
  endings: EndingDef[]
}

// รูปแบบของไฟล์ข้อมูลบนดิสก์
export type GameManifestFile = { newGame: NewGameDef; chapters: string[]; endings?: EndingDef[] }
export type ChapterFile = {
  items: ItemDef[]
  hypotheses: HypothesisDef[]
  cards?: CardDef[]
  memories?: MemoryDef[]
}
export type QuestFile = { quests: QuestDef[] }
export type PuzzleFile = { puzzles: PuzzleDef[] }
