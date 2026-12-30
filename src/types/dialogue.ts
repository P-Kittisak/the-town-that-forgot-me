import type { Condition, Effect } from '../engine/state/types'

// ข้อความทุกช่อง (text, speaker) เก็บเป็น Key ของไฟล์แปลภาษา ไม่ใช่ข้อความจริง

export type DialogueChoice = {
  text: string
  next: string | null
  // แสดงตัวเลือกนี้เมื่อเงื่อนไขเป็นจริง (ไม่ระบุ = แสดงเสมอ)
  if?: Condition
  // ผลที่เกิดเมื่อผู้เล่นเลือกข้อนี้
  effects?: Effect[]
}

export type DialogueNode = {
  // Key ของชื่อผู้พูด เช่น "character.ren" ; null = คำบรรยาย
  speaker: string | null
  text: string
  // ชื่อ Node ถัดไป หรือรายการกฎ (ใช้ข้อแรกที่เงื่อนไขเป็นจริง)
  next?: string | null | NextRule[]
  choices?: DialogueChoice[]
  // ผลที่เกิดเมื่อบรรทัดนี้ถูกแสดง
  effects?: Effect[]
  // ผลที่เกิดเมื่อผู้เล่นกดผ่านบรรทัดนี้ไปแล้ว (ใช้กับการเปลี่ยนฉากหลังบทสนทนาจบ)
  afterEffects?: Effect[]
}

// กฎเลือก Node เริ่มต้น : ใช้ข้อแรกที่เงื่อนไขเป็นจริง ข้อสุดท้ายต้องไม่มีเงื่อนไข
export type StartRule = {
  if?: Condition
  node: string
}

// กฎเลือก Node ถัดไป : เหมือนกฎเริ่มต้น แต่ node เป็น null ได้ หมายถึงจบบทสนทนา
export type NextRule = {
  if?: Condition
  node: string | null
}

export type Conversation = {
  start: string | StartRule[]
  nodes: Record<string, DialogueNode>
}

export type DialogueFile = {
  conversations: Record<string, Conversation>
}
