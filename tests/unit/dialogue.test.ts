import { beforeEach, describe, expect, it } from 'vitest'
import { setContent } from '../../src/engine/content/contentRegistry'
import type { GameContent } from '../../src/engine/content/types'
import { useGameStore } from '../../src/engine/state/gameStore'
import { clearDialogueRegistry, registerDialogueFile } from '../../src/engine/story/dialogueRegistry'
import { useDialogueStore } from '../../src/engine/story/dialogueStore'
import { validateDialogueFile } from '../../src/engine/story/dialogueValidation'
import type { DialogueFile } from '../../src/types/dialogue'

const content: GameContent = {
  newGame: { location: { mapId: 'm' }, effects: [] },
  items: [{ id: 'coin', category: 'key', name: 'coin.name', description: 'coin.desc' }],
  quests: [],
  puzzles: [],
  hypotheses: [],
  cards: [],
  memories: [],
  endings: [],
}

const sample: DialogueFile = {
  conversations: {
    linear: {
      start: 'a',
      nodes: {
        a: { speaker: null, text: 'line.a', next: 'b' },
        b: { speaker: 'character.ren', text: 'line.b' },
      },
    },
    branching: {
      start: 'ask',
      nodes: {
        ask: {
          speaker: null,
          text: 'line.ask',
          choices: [
            { text: 'choice.yes', next: 'yes', effects: [{ setFlag: 'said_yes' }] },
            { text: 'choice.no', next: null },
            { text: 'choice.pay', next: 'paid', if: { hasItem: 'coin' } },
          ],
        },
        yes: { speaker: null, text: 'line.yes' },
        paid: { speaker: null, text: 'line.paid' },
      },
    },
    // เริ่มต่างกันตามสถานะเกม และให้ไอเทมเมื่อแสดงบรรทัดแรก
    vending: {
      start: [{ if: { hasItem: 'coin' }, node: 'has_coin' }, { node: 'find_coin' }],
      nodes: {
        find_coin: { speaker: null, text: 'line.find', effects: [{ giveItem: 'coin' }] },
        has_coin: { speaker: null, text: 'line.has' },
      },
    },
  },
}

const store = () => useDialogueStore.getState()
const game = () => useGameStore.getState()

// จำลองผู้เล่นกดยืนยัน 2 ครั้ง : ครั้งแรกแสดงข้อความให้ครบ ครั้งที่สองไปต่อ
function revealAndConfirm() {
  store().confirm()
  store().confirm()
}

describe('validateDialogueFile', () => {
  it('ไฟล์ที่ถูกต้องไม่มีข้อผิดพลาด', () => {
    expect(validateDialogueFile(sample)).toEqual([])
  })

  it('จับ Node เริ่มต้นและ next ที่ไม่มีอยู่จริง', () => {
    const errors = validateDialogueFile({
      conversations: {
        broken: {
          start: 'missing',
          nodes: {
            a: { speaker: null, text: 'x', next: 'nowhere' },
            b: { speaker: null, text: 'y', choices: [{ text: 'c', next: 'gone' }] },
          },
        },
      },
    })
    expect(errors).toHaveLength(3)
  })

  it('กฎเริ่มต้นต้องมีข้อสำรองที่ไม่มีเงื่อนไข และตัวเลือกต้องมีข้อที่แสดงเสมอ', () => {
    const errors = validateDialogueFile({
      conversations: {
        rules: {
          start: [{ if: { flag: 'x' }, node: 'a' }],
          nodes: {
            a: { speaker: null, text: 'x', choices: [{ text: 'c', next: null, if: { flag: 'y' } }] },
          },
        },
      },
    })
    expect(errors).toHaveLength(2)
  })
})

describe('dialogueStore', () => {
  beforeEach(() => {
    setContent(content)
    clearDialogueRegistry()
    registerDialogueFile(sample)
    store().end()
    game().newGame()
  })

  it('เริ่มบทสนทนาที่ไม่มีอยู่ไม่ได้', () => {
    expect(store().start('nope')).toBe(false)
    expect(store().node).toBeNull()
  })

  it('เริ่มบทสนทนาซ้อนกันไม่ได้', () => {
    expect(store().start('linear')).toBe(true)
    expect(store().start('branching')).toBe(false)
    expect(store().conversationId).toBe('linear')
  })

  it('กดยืนยันครั้งแรกแสดงข้อความให้ครบ ครั้งถัดไปจึงไปบรรทัดใหม่', () => {
    store().start('linear')
    expect(store().nodeId).toBe('a')
    expect(store().revealed).toBe(false)

    store().confirm()
    expect(store().nodeId).toBe('a')
    expect(store().revealed).toBe(true)

    store().confirm()
    expect(store().nodeId).toBe('b')
    expect(store().revealed).toBe(false)
  })

  it('จบบทสนทนาเมื่อไม่มีบรรทัดถัดไป', () => {
    store().start('linear')
    revealAndConfirm()
    revealAndConfirm()
    expect(store().node).toBeNull()
    expect(store().conversationId).toBeNull()
  })

  it('เลื่อนตัวเลือกวนรอบ และยืนยันข้อที่ชี้อยู่', () => {
    store().start('branching')
    store().moveSelection(1)
    expect(store().selectedChoice).toBe(0) // ข้อความยังไม่ครบ ยังเลื่อนไม่ได้

    store().markRevealed()
    store().moveSelection(-1)
    expect(store().selectedChoice).toBe(1)
    store().moveSelection(1)
    expect(store().selectedChoice).toBe(0)

    store().confirm()
    expect(store().nodeId).toBe('yes')
  })

  it('ตัวเลือกที่ next เป็น null จบบทสนทนา', () => {
    store().start('branching')
    store().markRevealed()
    store().choose(1)
    expect(store().node).toBeNull()
  })

  it('ซ่อนตัวเลือกที่เงื่อนไขไม่เป็นจริง และทำ Effect ของข้อที่เลือก', () => {
    store().start('branching')
    expect(store().choices.map((choice) => choice.text)).toEqual(['choice.yes', 'choice.no'])

    store().markRevealed()
    store().choose(0)
    expect(game().flags.said_yes).toBe(true)
    store().end()

    game().applyEffects([{ giveItem: 'coin' }])
    store().start('branching')
    expect(store().choices.map((choice) => choice.text)).toEqual([
      'choice.yes',
      'choice.no',
      'choice.pay',
    ])
    store().markRevealed()
    store().choose(2)
    expect(store().nodeId).toBe('paid')
  })

  it('เลือก Node เริ่มต้นตามสถานะเกม และทำ Effect เมื่อแสดงบรรทัด', () => {
    store().start('vending')
    expect(store().nodeId).toBe('find_coin')
    expect(game().items).toEqual(['coin'])
    revealAndConfirm()

    store().start('vending')
    expect(store().nodeId).toBe('has_coin')
  })
})
