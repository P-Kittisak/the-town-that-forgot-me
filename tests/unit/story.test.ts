import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { validateContent } from '../../src/engine/content/contentValidation'
import { parseMetaProgress, useMetaStore } from '../../src/engine/meta/metaStore'
import { evaluateCondition } from '../../src/engine/state/conditions'
import { runEffects } from '../../src/engine/state/gameLogic'
import { createEmptyState, type GameState } from '../../src/engine/state/types'
import { validateDialogueFile } from '../../src/engine/story/dialogueValidation'
import { realContent, realDialogues } from './realContent'
import { dialogue, flagValue, game, startStory, talk, type StoryRun } from './storyDriver'
import {
  BASE,
  playChapter1,
  playChapter2,
  playChapter3,
  playChapter4,
  playChapter5,
  playChapter6,
  playChapter7,
  playPrologue,
  playWholeGame,
  setRun,
} from './storyPlay'

let run: StoryRun

beforeEach(() => {
  run = startStory()
  setRun(run)
})

afterEach(() => run.stop())

describe('ข้อมูลจริงของทั้งเกม', () => {
  it('บทสนทนาและข้อมูลทุก Chapter ถูกต้อง', () => {
    for (const file of realDialogues) expect(validateDialogueFile(file)).toEqual([])
    expect(validateContent(realContent, realDialogues)).toEqual([])
  })

  it('มี 9 บท 8 ภารกิจที่ต่อกัน ฉากจบ 5 แบบ และความทรงจำ 3 ชุด', () => {
    expect(realDialogues).toHaveLength(9)
    expect(realContent.quests).toHaveLength(9)
    expect(realContent.endings.map((ending) => ending.id)).toEqual(['player', 'morning', 'promise', 'other', 'loop'])
    expect(realContent.memories.map((memory) => memory.id)).toEqual(['memory_house', 'memory_school', 'memory_night'])
  })
})

describe('เล่นทั้งเกมจาก Prologue ถึงฉากจบ', () => {
  it('ยอมรับความจริงพร้อมหลักฐานหลักครบ : THE MORNING', () => {
    expect(playWholeGame(BASE)).toBe('morning')
    expect(game().items).toEqual(expect.arrayContaining(['mother_diary', 'school_video', 'facility_record', 'mem_dinner', 'mem_classroom', 'mem_night']))
  })

  it('เก็บหลักฐานลับครบและถามจนรู้ความจริงทุกชั้น : THE PLAYER', () => {
    expect(playWholeGame({ ...BASE, secrets: true, phone: 'why', otherRen: 'ask' })).toBe('player')
    expect(flagValue('secretEvidence')).toBe(6)
    expect(flagValue('truthLevel')).toBe(7)
  })

  it('หลักฐานลับครบแต่ไม่ได้ถามหาความจริง : ได้ THE MORNING ไม่ใช่ฉากจบลับ', () => {
    expect(playWholeGame({ ...BASE, secrets: true })).toBe('morning')
    expect(flagValue('truthLevel')).toBe(5)
  })

  it('ใจดีกับยุยตลอดเรื่องแล้วเลือกเป็นผู้เฝ้าความทรงจำ : THE LAST PROMISE', () => {
    expect(playWholeGame({ ...BASE, kindToYui: true, final: 'promise' })).toBe('promise')
    expect(flagValue('yuiTrust')).toBe(2)
  })

  it('ลังเลต่อหน้าเร็นอีกคนแล้วยกที่ให้เขา : THE OTHER ME', () => {
    expect(playWholeGame({ ...BASE, otherRen: 'doubt', final: 'other' })).toBe('other')
  })

  it('เลือกอยู่กับยุยต่อไป : THE LOOP', () => {
    expect(playWholeGame({ ...BASE, final: 'stay' })).toBe('loop')
  })

  it('ตัวเลือกสุดท้ายที่ต้องมีเงื่อนไข จะไม่ปรากฏถ้าเงื่อนไขไม่ถึง', () => {
    playPrologue()
    playChapter1()
    for (const play of [playChapter2, playChapter3, playChapter4, playChapter5, playChapter6, playChapter7]) play(BASE)
    talk('ch7_core')
    expect(dialogue().start('ch8_yui')).toBe(true)
    for (let guard = 0; guard < 20 && dialogue().choices.length === 0; guard++) {
      dialogue().markRevealed()
      dialogue().confirm()
    }
    // ไม่ได้ใจดีกับยุย และไม่ได้ลังเลต่อหน้าเร็นอีกคน : เหลือแค่สองทาง
    expect(dialogue().choices.map((choice) => choice.text.split('.').pop())).toEqual(['truth', 'stay'])
  })

  it('เล่นจบแล้วคุยซ้ำไม่เกิดฉากจบซ้ำ', () => {
    playWholeGame(BASE)
    const before = run.events.length
    talk('ch8_yui')
    expect(run.events.slice(before).filter((event) => event.type === 'ending-reached')).toEqual([])
  })
})

describe('ตัวแปรเนื้อเรื่องและเงื่อนไข', () => {
  const state = (flags: GameState['flags']): GameState => ({ ...createEmptyState({ mapId: 'm' }), flags })

  it('addFlag บวกค่าสะสม เริ่มจาก 0 และลดได้', () => {
    const result = runEffects(state({}), [{ addFlag: 'trust' }, { addFlag: 'trust', amount: 2 }, { addFlag: 'trust', amount: -1 }], realContent)
    expect(result.state.flags.trust).toBe(2)
  })

  it('atLeast / atMost เทียบค่าตัวเลข โดยนับ Flag ที่ไม่มีค่าเป็น 0', () => {
    expect(evaluateCondition({ flag: 'trust', atLeast: 2 }, state({ trust: 2 }))).toBe(true)
    expect(evaluateCondition({ flag: 'trust', atLeast: 3 }, state({ trust: 2 }))).toBe(false)
    expect(evaluateCondition({ flag: 'trust', atLeast: 1 }, state({}))).toBe(false)
    expect(evaluateCondition({ flag: 'trust', atMost: 0 }, state({}))).toBe(true)
    expect(evaluateCondition({ flag: 'trust', atLeast: 1, atMost: 3 }, state({ trust: 4 }))).toBe(false)
  })

  it('ยอมรับความจริงโดยไม่มีหลักฐานรองรับ : ได้ THE LOOP เพราะเป็นเพียงคำพูด', () => {
    const result = runEffects(state({ 'final.choice': 'truth', truthLevel: 9 }), [{ resolveEnding: true }], realContent)
    expect(result.events).toEqual([{ type: 'ending-reached', endingId: 'loop' }])
    expect(result.state.flags['ending.reached']).toBe('loop')
  })
})

describe('บทสนทนาที่เปลี่ยนตามสิ่งที่ผู้เล่นทำ', () => {
  const linesOf = (conversationId: string, picks: string[] = []) => {
    const seen: string[] = []
    expect(dialogue().start(conversationId)).toBe(true)
    const remaining = [...picks]
    for (let guard = 0; guard < 40 && dialogue().node; guard++) {
      seen.push(String(dialogue().nodeId))
      dialogue().markRevealed()
      if (dialogue().choices.length > 0) {
        const wanted = remaining.shift()
        dialogue().choose(Math.max(0, dialogue().choices.findIndex((choice) => choice.text.endsWith(`.${wanted}`))))
      } else {
        dialogue().confirm()
      }
    }
    return seen
  }

  it('เสียงในโทรศัพท์รู้ว่าคืนแรกผู้เล่นรับสายหรือไม่', () => {
    game().applyEffects([{ startQuest: 'ch4_call' }, { setFlag: 'phone_answered' }])
    expect(linesOf('public_telephone', ['why'])).toContain('c4a')

    game().newGame()
    game().applyEffects([{ startQuest: 'ch4_call' }])
    expect(linesOf('public_telephone', ['refuse'])).toContain('c4b')
  })

  it('อ่านเสาโทริอิยังไม่ครบ ยังไม่ได้หลักฐาน ; ครบสี่ต้นจึงได้ และอ่านซ้ำไม่ได้ซ้ำ', () => {
    for (const tree of ['pine', 'plum', 'bamboo']) talk(`ch3_torii_${tree}`)
    expect(game().items).not.toContain('torii_names')
    expect(linesOf('ch3_torii_cherry')).toEqual(['n1', 'all', 'all2'])
    expect(game().items).toContain('torii_names')
    expect(linesOf('ch3_torii_pine')).toEqual(['n1'])
  })

  it('รอบที่วนกลับ : นายสถานีและเสียงในโทรศัพท์พูดต่างจากรอบแรก', () => {
    expect(linesOf('station_master')).toEqual(['n1', 'n2', 'n3'])
    expect(linesOf('public_telephone', ['choice_answer'])).toContain('answer2')

    game().newGame()
    game().applyEffects([{ setFlag: 'loop.count', value: 1 }])
    expect(linesOf('station_master')).toEqual(['loop1'])
    expect(linesOf('public_telephone', ['choice_answer'])).toContain('answer2_loop')
  })

  it('ถนนที่วนกลับ : เดินผิดทางเริ่มนับใหม่ ต้องเดินตะวันตก เหนือ ตะวันออก ตามลำดับ', () => {
    talk('ch6_exit_north')
    expect(flagValue('ch6.step')).toBe(0)
    talk('ch6_exit_west')
    expect(flagValue('ch6.step')).toBe(1)
    talk('ch6_exit_east') // ผิดลำดับ
    expect(flagValue('ch6.step')).toBe(0)
    talk('ch6_exit_west')
    talk('ch6_exit_north')
    talk('ch6_exit_east')
    expect(flagValue('ch6.step')).toBe(3)
    expect(run.mapId()).toBe('other_core')
  })
})

describe('ความคืบหน้าข้ามรอบการเล่น', () => {
  beforeEach(() => useMetaStore.getState().restore({ endings: [], loops: 0 }))

  it('จดฉากจบที่พบไม่ซ้ำ และนับรอบเมื่อจบแบบวนกลับ', () => {
    const meta = () => useMetaStore.getState()
    meta().recordEnding('morning')
    meta().recordEnding('loop')
    meta().recordEnding('loop')
    meta().recordEnding('morning')
    expect(meta().endings).toEqual(['morning', 'loop'])
    expect(meta().loops).toBe(2)
  })

  it('ข้อมูลที่เก็บไว้ผิดรูปแบบถูกปฏิเสธ', () => {
    expect(parseMetaProgress({ endings: ['loop', 4], loops: 2.9 })).toEqual({ endings: ['loop'], loops: 2 })
    expect(parseMetaProgress({ endings: 'loop', loops: 1 })).toBeNull()
    expect(parseMetaProgress(null)).toBeNull()
  })
})
