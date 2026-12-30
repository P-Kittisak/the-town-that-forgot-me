import type { Effect } from '../engine/state/types'
import type { Facing, WorldPosition } from './world'

export type DebugState = {
  mapId: string
  x: number
  y: number
  facing: Facing
  transitioning: boolean
}

export type DebugAudio = {
  state: string
  ambience: string
  // เสียงที่สั่งเล่นตามลำดับ : "sfx:<id>" และ "ambience:<id>"
  log: string[]
}

declare global {
  interface Window {
    // มีเฉพาะโหมด Dev ใช้โดย Test บน Browser
    __ttfm?: {
      getState: () => DebugState
      applyEffects: (effects: Effect[]) => void
      solvePuzzle: (puzzleId: string) => void
      travel: (position: WorldPosition) => void
      audio: () => DebugAudio
    }
  }
}
