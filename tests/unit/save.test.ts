import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setContent } from '../../src/engine/content/contentRegistry'
import { createSave, parseSave, SAVE_VERSION, SaveError } from '../../src/engine/save/saveData'
import {
  AUTO_SLOT,
  deleteSave,
  latestSave,
  listSaves,
  loadGame,
  readSetting,
  saveGame,
  setSaveStorage,
  writeSetting,
} from '../../src/engine/save/saveService'
import { MemorySaveStorage } from '../../src/engine/save/saveStorage'
import { selectGameState, useGameStore } from '../../src/engine/state/gameStore'
import { registerWorld } from '../../src/engine/state/worldBridge'
import { createEmptyState, type GameState } from '../../src/engine/state/types'
import type { WorldPosition } from '../../src/types/world'
import { realContent } from './realContent'

const game = () => useGameStore.getState()

const sampleState = (): GameState => ({
  location: { mapId: 'station_front', x: 120.5, y: 72, facing: 'left' },
  flags: { phone_checked: true, count: 2, name: 'ren' },
  items: ['train_ticket', 'letter_yui'],
  quests: { prologue_arrival: { status: 'active', done: ['read_letter'] } },
  puzzles: { station_locker: { solved: false, attempts: 3 } },
  hypotheses: { been_here: 'plausible' },
  memoryReturn: { mapId: 'house_interior', x: 232, y: 88, facing: 'up', spawnId: undefined },
  playTimeMs: 90_000,
})

describe('parseSave', () => {
  it('อ่าน Save ที่ผ่านการแปลงเป็น JSON แล้วได้สถานะเดิมครบ', () => {
    const save = createSave(sampleState(), 1_800_000_000_000)
    const restored = parseSave(JSON.parse(JSON.stringify(save)))
    expect(restored).toEqual({ version: SAVE_VERSION, savedAt: 1_800_000_000_000, state: sampleState() })
  })

  it('ช่องที่ขาดหรือผิดรูปแบบใช้ค่าว่างแทน (Save จากเกมรุ่นเก่ายังโหลดได้)', () => {
    const restored = parseSave({
      version: 1,
      savedAt: 5,
      state: {
        location: { mapId: 'station_platform', facing: 'sideways', x: 'ten' },
        flags: { ok: true, bad: { nested: 1 } },
        items: ['a', 7, null],
        quests: { q: { status: 'weird', done: 'x' }, broken: 4 },
        hypotheses: { h: 'maybe' },
      },
    })
    expect(restored.state).toEqual({
      ...createEmptyState({ mapId: 'station_platform', spawnId: undefined, x: undefined, y: undefined, facing: undefined }),
      flags: { ok: true },
      items: ['a'],
      quests: { q: { status: 'active', done: [] } },
    })
  })

  it('ปฏิเสธข้อมูลที่ใช้ไม่ได้', () => {
    expect(() => parseSave(null)).toThrow(SaveError)
    expect(() => parseSave('text')).toThrow(SaveError)
    expect(() => parseSave({ state: sampleState() })).toThrow(SaveError)
    expect(() => parseSave({ version: 1, state: { flags: {} } })).toThrow(SaveError)
    expect(() => parseSave({ version: SAVE_VERSION + 1, state: sampleState() })).toThrow(SaveError)
  })
})

describe('saveService', () => {
  let storage: MemorySaveStorage

  beforeEach(() => {
    storage = new MemorySaveStorage()
    setSaveStorage(storage)
    setContent(realContent)
    registerWorld(null)
    game().newGame()
  })

  afterEach(() => registerWorld(null))

  it('บันทึกแล้วโหลดกลับมาได้สถานะเดิม แม้เล่นต่อไปแล้ว', async () => {
    game().applyEffects([{ giveItem: 'letter_yui' }, { setFlag: 'phone_checked' }])
    game().addPlayTime(12_000)
    const saved = selectGameState(game())
    await saveGame('slot1', 1000)

    game().applyEffects([{ giveItem: 'torn_photo' }, { setFlag: 'other' }])
    game().recordPuzzleAttempt('station_locker')
    expect(selectGameState(game())).not.toEqual(saved)

    await loadGame('slot1')
    expect(selectGameState(game())).toEqual(saved)
  })

  it('บันทึกตำแหน่งปัจจุบันของผู้เล่นจากฉากเกม และย้ายผู้เล่นกลับไปตอนโหลด', async () => {
    const position: WorldPosition = { mapId: 'station_front', x: 200, y: 80, facing: 'up' }
    const travelled: WorldPosition[] = []
    registerWorld({
      getPosition: () => position,
      travel: (target) => travelled.push(target),
      flushPlayTime: () => game().addPlayTime(500),
    })

    await saveGame('slot2', 1000)
    expect(game().location).toEqual(position)

    game().setLocation({ mapId: 'station_platform', spawnId: 'start' })
    await loadGame('slot2')
    expect(game().location).toEqual(position)
    expect(travelled).toEqual([position])
  })

  it('รายการ Save แสดงทุกช่อง และ Save ล่าสุดคือช่องที่บันทึกทีหลังสุด', async () => {
    expect(await latestSave()).toBeNull()

    await saveGame('slot1', 1000)
    await saveGame(AUTO_SLOT, 3000)
    await saveGame('slot3', 2000)

    const slots = await listSaves()
    expect(slots.map((slot) => [slot.slotId, slot.save?.savedAt ?? null])).toEqual([
      ['auto', 3000],
      ['slot1', 1000],
      ['slot2', null],
      ['slot3', 2000],
    ])
    expect((await latestSave())?.slotId).toBe(AUTO_SLOT)
  })

  it('ช่องที่ข้อมูลเสียหายถูกทำเครื่องหมาย ไม่ทำให้รายการทั้งหมดพัง และโหลดไม่ได้', async () => {
    await saveGame('slot1', 1000)
    await storage.write('slot2', { version: 1, state: 'garbage' })

    const slots = await listSaves()
    expect(slots.find((slot) => slot.slotId === 'slot2')).toEqual({ slotId: 'slot2', save: null, corrupted: true })
    expect((await latestSave())?.slotId).toBe('slot1')

    const before = selectGameState(game())
    await expect(loadGame('slot2')).rejects.toThrow(SaveError)
    await expect(loadGame('slot3')).rejects.toThrow(SaveError)
    expect(selectGameState(game())).toEqual(before)
  })

  it('ลบ Save และเก็บการตั้งค่าได้', async () => {
    await saveGame('slot1', 1000)
    await deleteSave('slot1')
    expect((await listSaves()).every((slot) => slot.save === null)).toBe(true)

    await writeSetting('language', 'en')
    expect(await readSetting('language')).toBe('en')
  })
})
