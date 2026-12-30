import { create } from 'zustand'

// ฉากจบที่ทำให้เรื่องวนกลับไปเริ่มใหม่ : การเริ่มเกมครั้งถัดไปจะมีบทสนทนาบางส่วนเปลี่ยนไป
export const LOOP_ENDING = 'loop'

export type MetaProgress = {
  // id ของฉากจบที่ผู้เล่นเคยพบ
  endings: string[]
  // จำนวนครั้งที่จบด้วยฉากจบแบบวนกลับ
  loops: number
}

type MetaState = MetaProgress & {
  recordEnding: (endingId: string) => void
  restore: (progress: MetaProgress) => void
}

// ความคืบหน้าที่อยู่ข้ามรอบการเล่น ไม่ผูกกับ Save ช่องใด
export const useMetaStore = create<MetaState>((set, get) => ({
  endings: [],
  loops: 0,
  recordEnding: (endingId) => {
    const { endings, loops } = get()
    set({
      endings: endings.includes(endingId) ? endings : [...endings, endingId],
      loops: endingId === LOOP_ENDING ? loops + 1 : loops,
    })
  },
  restore: (progress) => set(progress),
}))

// อ่านความคืบหน้าจากข้อมูลที่เก็บไว้ ; รูปแบบผิดคืน null
export function parseMetaProgress(raw: unknown): MetaProgress | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { endings, loops } = raw as Record<string, unknown>
  if (!Array.isArray(endings) || typeof loops !== 'number' || !Number.isFinite(loops)) return null
  return {
    endings: endings.filter((entry): entry is string => typeof entry === 'string'),
    loops: Math.max(0, Math.floor(loops)),
  }
}
