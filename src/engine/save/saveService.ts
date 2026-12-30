import { emitGameEvent } from '../state/gameEvents'
import { selectGameState, useGameStore } from '../state/gameStore'
import { getWorld } from '../state/worldBridge'
import { createSave, parseSave, SaveError, type SaveData } from './saveData'
import { IndexedDbSaveStorage, type SaveStorage } from './saveStorage'

export const AUTO_SLOT = 'auto'
export const MANUAL_SLOTS = ['slot1', 'slot2', 'slot3'] as const
export const ALL_SLOTS: readonly string[] = [AUTO_SLOT, ...MANUAL_SLOTS]

// ข้อมูลย่อของ 1 ช่อง สำหรับแสดงในรายการ Save
export type SaveSlot = {
  slotId: string
  // null = ช่องว่าง
  save: SaveData | null
  // true = มีข้อมูลแต่อ่านไม่ได้
  corrupted: boolean
}

let storage: SaveStorage | null = null

function getStorage(): SaveStorage {
  storage ??= new IndexedDbSaveStorage()
  return storage
}

// เปลี่ยนที่เก็บ Save (ใช้ใน Test และรองรับที่เก็บแบบอื่นในอนาคต)
export function setSaveStorage(next: SaveStorage): void {
  storage = next
}

export async function saveGame(slotId: string, now = Date.now()): Promise<SaveData> {
  const world = getWorld()
  if (world) {
    world.flushPlayTime()
    useGameStore.getState().setLocation(world.getPosition())
  }

  const save = createSave(selectGameState(useGameStore.getState()), now)
  await getStorage().write(slotId, save)
  emitGameEvent({ type: 'game-saved', slotId, auto: slotId === AUTO_SLOT })
  return save
}

export async function listSaves(): Promise<SaveSlot[]> {
  const raw = await getStorage().readAll()
  return ALL_SLOTS.map((slotId) => {
    if (raw[slotId] === undefined) return { slotId, save: null, corrupted: false }
    try {
      return { slotId, save: parseSave(raw[slotId]), corrupted: false }
    } catch {
      return { slotId, save: null, corrupted: true }
    }
  })
}

// Save ที่บันทึกล่าสุดจากทุกช่อง ; ไม่มีคืน null
export async function latestSave(): Promise<SaveSlot | null> {
  const slots = (await listSaves()).filter((slot) => slot.save !== null)
  if (slots.length === 0) return null
  return slots.reduce((latest, slot) =>
    (slot.save?.savedAt ?? 0) > (latest.save?.savedAt ?? 0) ? slot : latest,
  )
}

// โหลด Save เข้าสถานะเกม และย้ายผู้เล่นไปตำแหน่งที่บันทึกไว้ถ้าฉากเกมกำลังทำงาน
export async function loadGame(slotId: string): Promise<SaveData> {
  const raw = await getStorage().read(slotId)
  if (raw === undefined || raw === null) throw new SaveError('ช่องนี้ไม่มี Save')
  const save = parseSave(raw)
  useGameStore.getState().loadState(save.state)
  getWorld()?.travel(save.state.location)
  return save
}

export async function deleteSave(slotId: string): Promise<void> {
  await getStorage().remove(slotId)
}

export async function readSetting(key: string): Promise<unknown> {
  return getStorage().getSetting(key)
}

export async function writeSetting(key: string, value: unknown): Promise<void> {
  await getStorage().setSetting(key, value)
}
