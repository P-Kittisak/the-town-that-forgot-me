import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { audio } from '../../src/engine/audio/audioEngine'
import { parseAudioSettings, useAudioStore } from '../../src/engine/audio/audioStore'
import { SOUND_IDS, soundForEvent, volumeToGain } from '../../src/engine/audio/sounds'
import { setContent } from '../../src/engine/content/contentRegistry'
import type { SequencePuzzleDef } from '../../src/engine/content/types'
import { evaluateHypothesis } from '../../src/engine/investigation/hypothesis'
import {
  checkPuzzleAnswer,
  isAnswerComplete,
  moveSequenceItem,
} from '../../src/engine/puzzle/puzzleEngine'
import { onGameEvent } from '../../src/engine/state/gameEvents'
import { useGameStore } from '../../src/engine/state/gameStore'
import type { GameEvent } from '../../src/engine/state/types'
import { clearDialogueRegistry, registerDialogueFile } from '../../src/engine/story/dialogueRegistry'
import { useDialogueStore } from '../../src/engine/story/dialogueStore'
import { buildQuestViews, currentObjective } from '../../src/ui/journal/questView'
import { realContent, realDialogues } from './realContent'

const game = () => useGameStore.getState()
const dialogue = () => useDialogueStore.getState()
const register = realContent.puzzles.find(
  (puzzle): puzzle is SequencePuzzleDef => puzzle.id === 'temple_register',
)!

let events: GameEvent[] = []
let stopListening = () => {}

// อ่านบทสนทนาที่เปิดอยู่จนจบ โดยเลือกตัวเลือกแรกเสมอ
function readToEnd() {
  for (let guard = 0; guard < 50 && dialogue().node; guard++) {
    dialogue().markRevealed()
    dialogue().confirm()
  }
  expect(dialogue().node).toBeNull()
}

function talk(conversationId: string) {
  expect(dialogue().start(conversationId), conversationId).toBe(true)
  readToEnd()
}

beforeEach(() => {
  setContent(realContent)
  clearDialogueRegistry()
  realDialogues.forEach(registerDialogueFile)
  dialogue().end()
  events = []
  stopListening = onGameEvent((event) => {
    events.push(event)
    // ทำหน้าที่แทนตัวต่อเหตุการณ์ของเกมจริง : เริ่มบทสนทนาที่ถูกสั่งจาก Effect
    if (event.type === 'start-dialogue') dialogue().start(event.conversationId)
  })
  game().newGame()
})

afterEach(() => stopListening())

describe('ปริศนาเรียงลำดับ', () => {
  const order = register.items.map((item) => item.id)

  it('สลับแผ่นกับแผ่นข้างเคียง และไม่เลื่อนเกินขอบ', () => {
    expect(moveSequenceItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveSequenceItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveSequenceItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveSequenceItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })

  it('ลำดับตั้งต้นยังไม่ใช่คำตอบ และลำดับที่เริ่มจากชื่อเมืองแล้วไล่ตามปีคือคำตอบ', () => {
    expect(isAnswerComplete(register, order)).toBe(true)
    expect(checkPuzzleAnswer(register, order)).toBe(false)
    expect(checkPuzzleAnswer(register, ['kisaragi', 'yayoi', 'uzuki', 'mutsuki'])).toBe(true)
    expect(checkPuzzleAnswer(register, ['mutsuki', 'kisaragi', 'yayoi', 'uzuki'])).toBe(false)
    expect(checkPuzzleAnswer(register, ['kisaragi', 'yayoi', 'uzuki'])).toBe(false)
  })
})

describe('ฉากจบ Prologue', () => {
  it('ออกจากสถานีก่อนภารกิจจบ : เร็นยังไม่ไป และ Chapter 1 ยังไม่เริ่ม', () => {
    talk('prologue_leave')
    expect(game().flags['chapter1.started']).toBeUndefined()
    expect(events.some((event) => event.type === 'travel')).toBe(false)
  })

  it('ออกจากสถานีหลังภารกิจจบ : เล่นเสียงรถไฟ เริ่ม Chapter 1 ย้ายไปเมือง และแสดงฉากเปิด', () => {
    game().applyEffects([{ giveItem: 'letter_yui' }, { setFlag: 'visited.station_front' }, { setFlag: 'phone_checked' }])
    game().solvePuzzle('station_locker')
    readToEnd()
    expect(game().quests.prologue_arrival.status).toBe('completed')

    events = []
    talk('prologue_leave')

    expect(game().flags['chapter1.started']).toBe(true)
    expect(game().quests.ch1_empty_town).toEqual({ status: 'active', done: [] })
    expect(events).toContainEqual({ type: 'play-sound', soundId: 'train' })
    // ย้ายแผนที่และฉากเปิดต้องเกิดหลังบทสนทนาจบ จึงอยู่ท้ายสุดตามลำดับนี้
    expect(events.slice(-2)).toEqual([
      { type: 'travel', position: { mapId: 'town_street', spawnId: 'from_station' } },
      { type: 'show-card', cardId: 'ch1_title' },
    ])
  })
})

describe('Chapter 1 เล่นจบได้ตามลำดับเนื้อเรื่อง', () => {
  const objectiveNow = () =>
    currentObjective(buildQuestViews(realContent.quests, game()).filter((quest) => quest.id === 'ch1_empty_town'))
      ?.objective?.id

  beforeEach(() => {
    game().applyEffects([{ setFlag: 'chapter1.started' }, { startQuest: 'ch1_empty_town' }, { giveItem: 'letter_yui' }])
  })

  it('เดินเรื่องครบ : บ้าน, เพื่อนบ้าน, ร้านถ่ายรูป, วัด, สุสาน แล้วแสดงฉากจบ', () => {
    expect(objectiveNow()).toBe('find_home')

    talk('ch1_neighbor') // ยังไม่ได้ดูบ้าน : เพื่อนบ้านยังไม่เล่าอะไร
    expect(game().flags['ch1.neighbor_talked']).toBeUndefined()

    talk('ch1_house_door')
    talk('ch1_nameplate')
    expect(objectiveNow()).toBe('ask_neighbor')

    talk('ch1_neighbor')
    expect(objectiveNow()).toBe('see_photo')

    talk('ch1_shopkeeper') // ยังไม่เห็นรูป : เจ้าของร้านยังไม่พูดถึงวัด
    expect(game().flags['ch1.shopkeeper_asked']).toBeUndefined()
    talk('ch1_shop_window')
    talk('ch1_shopkeeper')
    expect(objectiveNow()).toBe('read_register')

    talk('ch1_priest')
    talk('ch1_calendar_sign')
    talk('ch1_register_box')
    expect(events).toContainEqual({ type: 'open-puzzle', puzzleId: 'temple_register' })

    game().solvePuzzle('temple_register')
    readToEnd() // บทสนทนาเปิดสมุดผู้เสียชีวิตเริ่มเองหลังไขปริศนา
    expect(game().items).toContain('death_register')
    expect(objectiveNow()).toBe('find_grave')

    events = []
    talk('ch1_grave')
    expect(game().items).toEqual(
      expect.arrayContaining(['house_nameplate', 'shop_photo', 'calendar_note', 'death_register', 'ren_grave']),
    )
    expect(game().quests.ch1_empty_town.status).toBe('completed')
    expect(game().flags['chapter1.completed']).toBe(true)
    expect(events).toContainEqual({ type: 'play-sound', soundId: 'bell' })
    expect(events[events.length - 1]).toEqual({ type: 'show-card', cardId: 'ch1_end' })
    // จบ Chapter 1 แล้วภารกิจของ Chapter 2 เริ่มทันที
    expect(game().quests.ch2_house).toEqual({ status: 'active', done: [] })
  })

  it('ตรวจสอบซ้ำหลังจบแล้วได้บทสนทนาสั้น ไม่ให้ไอเทมหรือแสดงฉากจบซ้ำ', () => {
    for (const id of ['ch1_house_door', 'ch1_nameplate', 'ch1_shop_window', 'ch1_calendar_sign']) talk(id)
    game().solvePuzzle('temple_register')
    readToEnd()
    talk('ch1_grave')

    events = []
    for (const id of ['ch1_house_door', 'ch1_nameplate', 'ch1_shop_window', 'ch1_calendar_sign', 'ch1_register_box']) {
      talk(id)
    }
    expect(events).toEqual([])

    // หลุมศพ : ครั้งถัดไปพบกุญแจของ Chapter 2 หลังจากนั้นจึงเป็นบทสนทนาสั้น
    talk('ch1_grave')
    expect(game().items).toContain('house_key')
    events = []
    talk('ch1_grave')
    expect(events).toEqual([])
  })

  it('สมมติฐานของ Chapter 1 : หลักฐานจากร้านถ่ายรูปขัดกับการที่เร็นตายไปแล้ว', () => {
    const byId = (id: string) => realContent.hypotheses.find((entry) => entry.id === id)!
    expect(evaluateHypothesis(byId('ren_died'), ['death_register', 'ren_grave'])).toBe('supported')
    expect(evaluateHypothesis(byId('ren_died'), ['death_register'])).toBe('plausible')
    expect(evaluateHypothesis(byId('ren_died'), ['death_register', 'ren_grave', 'shop_photo'])).toBe('contradicted')
    expect(evaluateHypothesis(byId('register_forged'), ['death_register', 'letter_yui'])).toBe('supported')
    expect(evaluateHypothesis(byId('town_forgot'), ['house_nameplate', 'shop_photo'])).toBe('plausible')
  })
})

describe('เสียง', () => {
  it('เหตุการณ์ของเกมถูกจับคู่กับเสียง', () => {
    expect(soundForEvent({ type: 'item-added', itemId: 'x' })).toBe('item')
    expect(soundForEvent({ type: 'quest-completed', questId: 'x' })).toBe('quest')
    expect(soundForEvent({ type: 'puzzle-solved', puzzleId: 'x' })).toBe('solve')
    expect(soundForEvent({ type: 'game-saved', slotId: 'slot1', auto: false })).toBe('save')
    expect(soundForEvent({ type: 'game-saved', slotId: 'auto', auto: true })).toBeNull()
    expect(soundForEvent({ type: 'play-sound', soundId: 'phone' })).toBe('phone')
    expect(soundForEvent({ type: 'play-sound', soundId: 'no-such-sound' })).toBeNull()
    expect(soundForEvent({ type: 'game-loaded' })).toBeNull()
  })

  it('เสียงที่บทสนทนาสั่งเล่นทุกเสียงมีอยู่จริง', () => {
    const used = realDialogues.flatMap((file) =>
      Object.values(file.conversations).flatMap((conversation) =>
        Object.values(conversation.nodes).flatMap((node) =>
          [...(node.effects ?? []), ...(node.afterEffects ?? [])].flatMap((effect) =>
            'playSound' in effect ? [effect.playSound] : [],
          ),
        ),
      ),
    )
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter((id) => !(SOUND_IDS as readonly string[]).includes(id))).toEqual([])
  })

  it('ระดับเสียงแปลงเป็น Gain แบบเส้นโค้ง และปิดเสียงได้ 0', () => {
    expect(volumeToGain(1, false)).toBe(1)
    expect(volumeToGain(0.5, false)).toBe(0.25)
    expect(volumeToGain(0, false)).toBe(0)
    expect(volumeToGain(2, false)).toBe(1)
    expect(volumeToGain(0.8, true)).toBe(0)
  })

  it('การตั้งค่าเสียงถูกจำกัดช่วง และข้อมูลที่เก็บไว้ผิดรูปแบบถูกปฏิเสธ', () => {
    useAudioStore.getState().setVolume(1.7)
    expect(useAudioStore.getState().volume).toBe(1)
    useAudioStore.getState().setVolume(-3)
    expect(useAudioStore.getState().volume).toBe(0)

    expect(parseAudioSettings({ volume: 0.4, muted: true })).toEqual({ volume: 0.4, muted: true })
    expect(parseAudioSettings({ volume: 9, muted: false })).toEqual({ volume: 1, muted: false })
    expect(parseAudioSettings({ volume: 'loud', muted: false })).toBeNull()
    expect(parseAudioSettings(null)).toBeNull()
  })

  it('ไม่มี Web Audio (เช่น ตอนรัน Test) สั่งเล่นเสียงได้โดยไม่ผิดพลาด และบันทึกคำสั่งไว้', () => {
    const before = audio.log.length
    audio.unlock()
    audio.play('bell')
    audio.play('step')
    audio.play('step')
    audio.setAmbience('temple')
    expect(audio.state).toBe('unavailable')
    // เสียงเดิมที่เล่นติดกันบันทึกครั้งเดียว
    expect(audio.log.slice(before)).toEqual(['sfx:bell', 'sfx:step', 'ambience:temple'])
    audio.setAmbience('none')
  })
})
