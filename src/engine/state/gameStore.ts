import { create } from 'zustand'
import type { WorldPosition } from '../../types/world'
import { getContent, getPuzzle } from '../content/contentRegistry'
import { emitGameEvent } from './gameEvents'
import { runEffects } from './gameLogic'
import { createEmptyState, type Effect, type GameEvent, type GameState, type Verdict } from './types'

type GameActions = {
  // เริ่มเกมใหม่ตามที่กำหนดในข้อมูลเกม (ตำแหน่งเริ่ม, ไอเทมและภารกิจตั้งต้น)
  newGame: () => void
  // แทนที่สถานะทั้งหมดด้วยสถานะจาก Save
  loadState: (state: GameState) => void
  applyEffects: (effects: readonly Effect[] | undefined) => void
  setLocation: (location: WorldPosition) => void
  setMemoryReturn: (position: WorldPosition | null) => void
  addPlayTime: (milliseconds: number) => void
  recordPuzzleAttempt: (puzzleId: string) => void
  solvePuzzle: (puzzleId: string) => void
  setHypothesisVerdict: (hypothesisId: string, verdict: Verdict) => void
}

export type GameStore = GameState & GameActions

const STATE_KEYS = [
  'location',
  'flags',
  'items',
  'quests',
  'puzzles',
  'hypotheses',
  'memoryReturn',
  'playTimeMs',
] as const satisfies readonly (keyof GameState)[]

// ดึงเฉพาะส่วนที่เป็นสถานะเกม (ไม่รวมฟังก์ชัน) สำหรับบันทึก
export function selectGameState(store: GameState): GameState {
  const state = {} as Record<string, unknown>
  for (const key of STATE_KEYS) state[key] = store[key]
  return state as GameState
}

export const useGameStore = create<GameStore>((set, get) => {
  // ทำ Effect กับสถานะ เก็บผล แล้วค่อยแจ้งเหตุการณ์ (ผู้รับฟังจะเห็นสถานะใหม่แล้ว)
  const commit = (base: GameState, effects: readonly Effect[], extra: GameEvent[] = []) => {
    const result = runEffects(base, effects, getContent())
    set(result.state)
    for (const event of [...extra, ...result.events]) emitGameEvent(event)
  }

  return {
    ...createEmptyState({ mapId: '' }),

    newGame: () => {
      const { newGame } = getContent()
      commit(createEmptyState(newGame.location), newGame.effects)
    },

    loadState: (state) => {
      set(state)
      emitGameEvent({ type: 'game-loaded' })
    },

    applyEffects: (effects) => {
      if (!effects || effects.length === 0) return
      commit(selectGameState(get()), effects)
    },

    setLocation: (location) => set({ location }),

    setMemoryReturn: (position) => set({ memoryReturn: position }),

    addPlayTime: (milliseconds) => set({ playTimeMs: get().playTimeMs + milliseconds }),

    recordPuzzleAttempt: (puzzleId) => {
      const { puzzles } = get()
      const progress = puzzles[puzzleId] ?? { solved: false, attempts: 0 }
      set({ puzzles: { ...puzzles, [puzzleId]: { ...progress, attempts: progress.attempts + 1 } } })
    },

    solvePuzzle: (puzzleId) => {
      const puzzle = getPuzzle(puzzleId)
      const state = selectGameState(get())
      const progress = state.puzzles[puzzleId] ?? { solved: false, attempts: 0 }
      if (!puzzle || progress.solved) return
      const solved: GameState = {
        ...state,
        puzzles: { ...state.puzzles, [puzzleId]: { ...progress, solved: true } },
      }
      commit(solved, puzzle.onSolve, [{ type: 'puzzle-solved', puzzleId }])
    },

    setHypothesisVerdict: (hypothesisId, verdict) => {
      const state = selectGameState(get())
      // ผ่าน commit เพื่อให้ภารกิจที่รอผลสมมติฐานได้ตรวจเงื่อนไขด้วย
      commit({ ...state, hypotheses: { ...state.hypotheses, [hypothesisId]: verdict } }, [])
    },
  }
})
