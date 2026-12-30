import type { GameEvent } from './types'

type Listener = (event: GameEvent) => void

const listeners = new Set<Listener>()

// คืนฟังก์ชันสำหรับเลิกรับฟัง
export function onGameEvent(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitGameEvent(event: GameEvent): void {
  for (const listener of [...listeners]) listener(event)
}
