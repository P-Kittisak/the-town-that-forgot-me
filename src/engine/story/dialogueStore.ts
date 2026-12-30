import { create } from 'zustand'
import type { Conversation, DialogueChoice, DialogueNode, NextRule } from '../../types/dialogue'
import { evaluateCondition } from '../state/conditions'
import { useGameStore } from '../state/gameStore'
import { getConversation } from './dialogueRegistry'

// บรรทัดที่ผู้เล่นอ่านไปแล้ว เก็บไว้ให้ย้อนอ่านได้ (ไม่ถูกบันทึกลง Save)
export type HistoryEntry = {
  speaker: string | null
  text: string
  // ตัวเลือกที่ผู้เล่นเลือกในบรรทัดนี้ (Key คำแปล)
  choice?: string
}

const HISTORY_LIMIT = 60

type DialogueState = {
  conversationId: string | null
  nodeId: string | null
  node: DialogueNode | null
  // ตัวเลือกของ Node ปัจจุบันที่ผ่านเงื่อนไขแล้ว
  choices: DialogueChoice[]
  // ข้อความของ Node ปัจจุบันแสดงครบแล้วหรือยัง (เอฟเฟกต์พิมพ์ทีละตัว)
  revealed: boolean
  selectedChoice: number
  history: HistoryEntry[]

  start: (conversationId: string) => boolean
  // ปุ่มยืนยัน: ข้อความยังไม่ครบ -> แสดงให้ครบ, มีตัวเลือก -> เลือกข้อที่ชี้อยู่, ไม่มี -> ไปบรรทัดถัดไป
  confirm: () => void
  choose: (index: number) => void
  moveSelection: (delta: number) => void
  markRevealed: () => void
  end: () => void
  clearHistory: () => void
}

const idle = {
  conversationId: null,
  nodeId: null,
  node: null,
  choices: [],
  revealed: false,
  selectedChoice: 0,
}

// ชื่อ Node จากค่าที่เป็นชื่อตรงๆ หรือรายการกฎ (ใช้ข้อแรกที่เงื่อนไขเป็นจริงตามสถานะเกมตอนนี้)
function resolveTarget(target: string | null | undefined | NextRule[]): string | null | undefined {
  if (!Array.isArray(target)) return target
  const state = useGameStore.getState()
  return target.find((rule) => evaluateCondition(rule.if, state))?.node
}

const resolveStart = (conversation: Conversation) => resolveTarget(conversation.start)

export const useDialogueStore = create<DialogueState>((set, get) => {
  const goTo = (nodeId: string | null | undefined) => {
    const { conversationId } = get()
    const conversation = conversationId ? getConversation(conversationId) : undefined
    const node = nodeId ? conversation?.nodes[nodeId] : undefined
    if (!nodeId || !node) {
      set(idle)
      return
    }

    // ทำ Effect ก่อนกรองตัวเลือก ตัวเลือกจะได้เห็นสถานะหลัง Effect
    useGameStore.getState().applyEffects(node.effects)
    const state = useGameStore.getState()
    const choices = (node.choices ?? []).filter((choice) => evaluateCondition(choice.if, state))
    const history = [...get().history, { speaker: node.speaker, text: node.text }].slice(-HISTORY_LIMIT)
    set({ nodeId, node, choices, revealed: false, selectedChoice: 0, history })
  }

  return {
    ...idle,
    history: [],

    start: (conversationId) => {
      const conversation = getConversation(conversationId)
      if (!conversation) {
        console.error(`ไม่พบบทสนทนา "${conversationId}"`)
        return false
      }
      if (get().node) {
        console.error(`เริ่มบทสนทนา "${conversationId}" ไม่ได้ เพราะมีบทสนทนาอื่นค้างอยู่`)
        return false
      }
      set({ conversationId })
      goTo(resolveStart(conversation))
      return get().node !== null
    },

    confirm: () => {
      const { node, choices, revealed, selectedChoice } = get()
      if (!node) return
      if (!revealed) {
        set({ revealed: true })
        return
      }
      if (choices.length > 0) {
        get().choose(selectedChoice)
        return
      }
      // ไปบรรทัดถัดไปก่อนทำ afterEffects : ถ้าเป็นบรรทัดสุดท้าย บทสนทนาจะปิดก่อนฉากเปลี่ยน
      goTo(resolveTarget(node.next))
      useGameStore.getState().applyEffects(node.afterEffects)
    },

    choose: (index) => {
      const { choices, revealed } = get()
      const choice = choices[index]
      if (!choice || !revealed) return
      const leaving = get().node
      // จดตัวเลือกที่เลือกไว้กับบรรทัดล่าสุดในประวัติ
      const history = get().history
      if (history.length > 0) {
        set({ history: [...history.slice(0, -1), { ...history[history.length - 1], choice: choice.text }] })
      }
      useGameStore.getState().applyEffects(choice.effects)
      goTo(choice.next)
      useGameStore.getState().applyEffects(leaving?.afterEffects)
    },

    moveSelection: (delta) => {
      const { choices, revealed, selectedChoice } = get()
      if (choices.length === 0 || !revealed) return
      set({ selectedChoice: (selectedChoice + delta + choices.length) % choices.length })
    },

    markRevealed: () => {
      if (get().node) set({ revealed: true })
    },

    end: () => set(idle),

    clearHistory: () => set({ history: [] }),
  }
})

export const isDialogueActive = (): boolean => useDialogueStore.getState().node !== null
