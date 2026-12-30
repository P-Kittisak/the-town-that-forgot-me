import { create } from 'zustand'
import { audio } from './audioEngine'

export type AudioSettings = { volume: number; muted: boolean }

type AudioState = AudioSettings & {
  setVolume: (volume: number) => void
  setMuted: (muted: boolean) => void
}

export const DEFAULT_AUDIO: AudioSettings = { volume: 0.7, muted: false }

// การตั้งค่าเสียงของผู้เล่น ; ทุกครั้งที่เปลี่ยนจะส่งต่อให้ตัวเล่นเสียง
export const useAudioStore = create<AudioState>((set, get) => ({
  ...DEFAULT_AUDIO,
  setVolume: (volume) => {
    const clamped = Math.min(1, Math.max(0, volume))
    set({ volume: clamped })
    audio.setLevel(clamped, get().muted)
  },
  setMuted: (muted) => {
    set({ muted })
    audio.setLevel(get().volume, muted)
  },
}))

// อ่านการตั้งค่าเสียงจากข้อมูลที่เก็บไว้ ; รูปแบบผิดคืน null
export function parseAudioSettings(raw: unknown): AudioSettings | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { volume, muted } = raw as Record<string, unknown>
  if (typeof volume !== 'number' || !Number.isFinite(volume) || typeof muted !== 'boolean') return null
  return { volume: Math.min(1, Math.max(0, volume)), muted }
}
