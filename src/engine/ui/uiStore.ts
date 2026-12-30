import { create } from 'zustand'
import { audio } from '../audio/audioEngine'

export type Panel = 'inventory' | 'journal' | 'board' | 'menu'

// ข้อความแจ้งเตือนสั้นๆ : text เป็น Key คำแปล, values เป็น Key คำแปลของค่าที่จะแทนใน {ชื่อ}
export type Toast = {
  id: number
  text: string
  values?: Record<string, string>
}

type UiState = {
  panel: Panel | null
  puzzleId: string | null
  // ฉากเปิด / จบ Chapter ที่กำลังแสดง
  cardId: string | null
  // ผู้เล่นขอกลับหน้าเมนูหลัก (ตัวโปรแกรมหลักรับไปปิดฉากเกม)
  titleRequested: boolean
  // เพิ่มขึ้นทุกครั้งที่บันทึกอัตโนมัติสำเร็จ HUD ใช้แสดงเครื่องหมายสั้นๆ แทนข้อความแจ้งเตือน
  autosaveCount: number
  toasts: Toast[]

  openPanel: (panel: Panel) => void
  togglePanel: (panel: Panel) => void
  closePanel: () => void
  openPuzzle: (puzzleId: string) => void
  closePuzzle: () => void
  showCard: (cardId: string) => void
  closeCard: () => void
  requestTitle: () => void
  clearTitleRequest: () => void
  markAutosaved: () => void
  pushToast: (text: string, values?: Record<string, string>) => void
  dismissToast: (id: number) => void
  reset: () => void
}

const MAX_TOASTS = 4
let nextToastId = 1

export const useUiStore = create<UiState>((set, get) => ({
  panel: null,
  puzzleId: null,
  cardId: null,
  titleRequested: false,
  autosaveCount: 0,
  toasts: [],

  openPanel: (panel) => {
    audio.play('open')
    set({ panel })
  },
  togglePanel: (panel) => {
    const closing = get().panel === panel
    audio.play(closing ? 'close' : 'open')
    set({ panel: closing ? null : panel })
  },
  closePanel: () => {
    if (get().panel !== null) audio.play('close')
    set({ panel: null })
  },
  openPuzzle: (puzzleId) => set({ puzzleId, panel: null }),
  closePuzzle: () => set({ puzzleId: null }),
  showCard: (cardId) => set({ cardId, panel: null }),
  closeCard: () => set({ cardId: null }),
  requestTitle: () => set({ titleRequested: true }),
  clearTitleRequest: () => set({ titleRequested: false }),
  markAutosaved: () => set({ autosaveCount: get().autosaveCount + 1 }),

  pushToast: (text, values) => {
    const toast: Toast = { id: nextToastId++, text, values }
    set({ toasts: [...get().toasts, toast].slice(-MAX_TOASTS) })
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),

  reset: () => set({ panel: null, puzzleId: null, cardId: null, toasts: [] }),
}))

// มีหน้าต่าง UI ที่ต้องหยุดการควบคุมตัวละครอยู่หรือไม่
export const isUiBlocking = (): boolean => {
  const { panel, puzzleId, cardId } = useUiStore.getState()
  return panel !== null || puzzleId !== null || cardId !== null
}
