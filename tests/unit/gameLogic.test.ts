import { describe, expect, it } from 'vitest'
import type { GameContent } from '../../src/engine/content/types'
import { evaluateCondition } from '../../src/engine/state/conditions'
import { runEffects } from '../../src/engine/state/gameLogic'
import { createEmptyState, type GameState } from '../../src/engine/state/types'

const content: GameContent = {
  newGame: { location: { mapId: 'm' }, effects: [] },
  items: [
    { id: 'letter', category: 'evidence', name: 'letter.name', description: 'letter.desc' },
    { id: 'key', category: 'key', name: 'key.name', description: 'key.desc' },
  ],
  quests: [
    {
      id: 'first',
      title: 'first.title',
      description: 'first.desc',
      objectives: [
        { id: 'get_letter', text: 'a', completeWhen: { hasItem: 'letter' } },
        { id: 'open_door', text: 'b', completeWhen: { flag: 'door_open' } },
      ],
      onComplete: [{ startQuest: 'second' }, { giveItem: 'key' }],
    },
    {
      id: 'second',
      title: 'second.title',
      description: 'second.desc',
      // เงื่อนไขนี้เป็นจริงทันทีที่ภารกิจแรกจบ จึงต้องสำเร็จต่อกันเป็นทอด
      objectives: [{ id: 'have_key', text: 'c', completeWhen: { hasItem: 'key' } }],
    },
  ],
  puzzles: [],
  hypotheses: [],
  cards: [],
  memories: [],
  endings: [],
}

const base = (): GameState => createEmptyState({ mapId: 'm' })

describe('evaluateCondition', () => {
  const state: GameState = {
    ...base(),
    flags: { met: true, count: 3, name: 'ren', off: false },
    items: ['letter'],
    quests: { first: { status: 'active', done: [] } },
    puzzles: { lock: { solved: true, attempts: 2 } },
    hypotheses: { h: 'plausible' },
  }

  it('ไม่ระบุเงื่อนไข เป็นจริงเสมอ', () => {
    expect(evaluateCondition(undefined, state)).toBe(true)
  })

  it('ตรวจ Flag แบบมีค่าและแบบเทียบค่า', () => {
    expect(evaluateCondition({ flag: 'met' }, state)).toBe(true)
    expect(evaluateCondition({ flag: 'off' }, state)).toBe(false)
    expect(evaluateCondition({ flag: 'missing' }, state)).toBe(false)
    expect(evaluateCondition({ flag: 'count', equals: 3 }, state)).toBe(true)
    expect(evaluateCondition({ flag: 'name', equals: 'yui' }, state)).toBe(false)
  })

  it('ตรวจไอเทม ปริศนา ภารกิจ และผลสมมติฐาน', () => {
    expect(evaluateCondition({ hasItem: 'letter' }, state)).toBe(true)
    expect(evaluateCondition({ puzzleSolved: 'lock' }, state)).toBe(true)
    expect(evaluateCondition({ puzzleSolved: 'other' }, state)).toBe(false)
    expect(evaluateCondition({ quest: 'first', status: 'active' }, state)).toBe(true)
    expect(evaluateCondition({ quest: 'second', status: 'inactive' }, state)).toBe(true)
    expect(evaluateCondition({ hypothesis: 'h', verdict: 'plausible' }, state)).toBe(true)
  })

  it('รวมเงื่อนไขด้วย not / all / any', () => {
    expect(evaluateCondition({ not: { hasItem: 'key' } }, state)).toBe(true)
    expect(evaluateCondition({ all: [{ flag: 'met' }, { hasItem: 'key' }] }, state)).toBe(false)
    expect(evaluateCondition({ any: [{ flag: 'off' }, { hasItem: 'letter' }] }, state)).toBe(true)
  })
})

describe('runEffects', () => {
  it('ไม่แก้สถานะเดิม', () => {
    const state = base()
    runEffects(state, [{ setFlag: 'a' }, { giveItem: 'letter' }], content)
    expect(state).toEqual(base())
  })

  it('ตั้ง Flag ให้ไอเทม และแจ้งเหตุการณ์ได้รับไอเทมครั้งเดียว', () => {
    const first = runEffects(base(), [{ setFlag: 'a' }, { setFlag: 'n', value: 2 }, { giveItem: 'letter' }], content)
    expect(first.state.flags).toEqual({ a: true, n: 2 })
    expect(first.state.items).toEqual(['letter'])
    expect(first.events).toEqual([{ type: 'item-added', itemId: 'letter' }])

    const again = runEffects(first.state, [{ giveItem: 'letter' }], content)
    expect(again.state.items).toEqual(['letter'])
    expect(again.events).toEqual([])
  })

  it('ลบไอเทมได้ และไม่ให้ไอเทมที่ไม่มีในข้อมูลเกม', () => {
    const state = { ...base(), items: ['letter'] }
    expect(runEffects(state, [{ removeItem: 'letter' }], content).state.items).toEqual([])
    expect(runEffects(state, [{ giveItem: 'ghost' }], content).state.items).toEqual(['letter'])
  })

  it('เป้าหมายภารกิจสำเร็จเองเมื่อเงื่อนไขเป็นจริง', () => {
    const started = runEffects(base(), [{ startQuest: 'first' }], content)
    expect(started.state.quests.first).toEqual({ status: 'active', done: [] })

    const progressed = runEffects(started.state, [{ giveItem: 'letter' }], content)
    expect(progressed.state.quests.first).toEqual({ status: 'active', done: ['get_letter'] })
    expect(progressed.events).toContainEqual({
      type: 'objective-completed',
      questId: 'first',
      objectiveId: 'get_letter',
    })
  })

  it('ภารกิจสำเร็จแล้วทำ onComplete ต่อ และภารกิจถัดไปสำเร็จต่อกันเป็นทอดได้', () => {
    const state = runEffects(base(), [{ startQuest: 'first' }, { giveItem: 'letter' }], content).state
    const result = runEffects(state, [{ setFlag: 'door_open' }], content)

    expect(result.state.quests.first.status).toBe('completed')
    expect(result.state.items).toContain('key')
    expect(result.state.quests.second).toEqual({ status: 'completed', done: ['have_key'] })
    expect(result.events.map((event) => event.type)).toEqual([
      'objective-completed',
      'quest-completed',
      'quest-started',
      'item-added',
      'objective-completed',
      'quest-completed',
    ])
  })

  it('เริ่มภารกิจซ้ำไม่ล้างความคืบหน้า', () => {
    const state = runEffects(base(), [{ startQuest: 'first' }, { giveItem: 'letter' }], content).state
    const again = runEffects(state, [{ startQuest: 'first' }], content)
    expect(again.state.quests.first.done).toEqual(['get_letter'])
    expect(again.events).toEqual([])
  })

  it('ส่งต่อคำสั่งเปิดปริศนาและเริ่มบทสนทนาเป็นเหตุการณ์', () => {
    const result = runEffects(base(), [{ openPuzzle: 'lock' }, { startDialogue: 'talk' }], content)
    expect(result.events).toEqual([
      { type: 'open-puzzle', puzzleId: 'lock' },
      { type: 'start-dialogue', conversationId: 'talk' },
    ])
  })
})
