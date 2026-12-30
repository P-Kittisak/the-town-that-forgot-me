import { describe, expect, it } from 'vitest'
import { collectTextKeys, validateContent } from '../../src/engine/content/contentValidation'
import type { GameContent } from '../../src/engine/content/types'
import { validateDialogueFile } from '../../src/engine/story/dialogueValidation'
import { realContent, realDialogues, tables } from './realContent'

describe('validateContent', () => {
  it('จับการอ้างถึงสิ่งที่ไม่มีอยู่ และคำตอบปริศนาที่ผิดรูปแบบ', () => {
    const broken: GameContent = {
      newGame: { location: { mapId: '' }, effects: [{ giveItem: 'ghost_item' }] },
      items: [{ id: 'a', category: 'evidence', name: 'a.name', description: 'a.desc' }],
      quests: [
        {
          id: 'q',
          title: 'q.title',
          description: 'q.desc',
          objectives: [{ id: 'o', text: 'o.text', completeWhen: { puzzleSolved: 'ghost_puzzle' } }],
          onComplete: [{ startQuest: 'ghost_quest' }],
        },
      ],
      puzzles: [
        {
          id: 'p',
          type: 'code',
          title: 'p.title',
          instructions: 'p.inst',
          clues: ['ghost_clue'],
          length: 4,
          solution: '12a',
          failText: 'p.fail',
          onSolve: [{ startDialogue: 'ghost_talk' }],
        },
      ],
      hypotheses: [],
      cards: [{ id: 'c', kind: 'title', heading: 'c.h', title: 'c.t', onDismiss: [{ showCard: 'ghost_card' }] }],
      memories: [],
      // ฉากจบใช้ฉากที่ไม่มี และฉากจบสุดท้ายมีเงื่อนไข (ไม่มีฉากจบรองรับ)
      endings: [{ id: 'e', name: 'e.name', card: 'ghost_card', requires: { flag: 'x' } }],
    }

    const errors = validateContent(broken, [])
    expect(errors).toHaveLength(11)
  })
})

describe('ข้อมูลจริงของเกม', () => {
  it('ไฟล์บทสนทนาถูกต้อง', () => {
    for (const file of realDialogues) expect(validateDialogueFile(file)).toEqual([])
  })

  it('ไอเทม ภารกิจ ปริศนา สมมติฐาน และบทสนทนา อ้างถึงกันถูกต้อง', () => {
    expect(validateContent(realContent, realDialogues)).toEqual([])
  })

  it('ข้อความทุก Key มีคำแปลครบทั้งไทยและอังกฤษ', () => {
    const keys = collectTextKeys(realContent, realDialogues)
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.filter((key) => !tables.th[key])).toEqual([])
    expect(keys.filter((key) => !tables.en[key])).toEqual([])
  })

  it('ไฟล์แปลไทยและอังกฤษมี Key ชุดเดียวกัน', () => {
    expect(Object.keys(tables.th).sort()).toEqual(Object.keys(tables.en).sort())
  })

  it('ข้อความที่ระบบสร้าง Key เอง (หมวดไอเทม, ผลสมมติฐาน, ชื่อแผนที่) มีคำแปล', () => {
    const keys = [
      ...['evidence', 'key', 'document', 'memory'].map((id) => `ui.inventory.category.${id}`),
      ...['supported', 'plausible', 'unsupported', 'contradicted'].flatMap((verdict) => [
        `ui.board.verdict.${verdict}`,
        `hypothesis.generic.${verdict}`,
      ]),
      `map.${realContent.newGame.location.mapId}`,
    ]
    expect(keys.filter((key) => !tables.th[key])).toEqual([])
  })
})
