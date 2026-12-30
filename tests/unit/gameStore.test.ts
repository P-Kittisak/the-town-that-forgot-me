import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setContent } from '../../src/engine/content/contentRegistry'
import { evaluateHypothesis } from '../../src/engine/investigation/hypothesis'
import { checkPuzzleAnswer, isAnswerComplete } from '../../src/engine/puzzle/puzzleEngine'
import { onGameEvent } from '../../src/engine/state/gameEvents'
import { useGameStore } from '../../src/engine/state/gameStore'
import type { GameEvent } from '../../src/engine/state/types'
import { buildQuestViews, currentObjective } from '../../src/ui/journal/questView'
import { formatPlayTime } from '../../src/ui/common/format'
import { realContent } from './realContent'

const game = () => useGameStore.getState()
const locker = realContent.puzzles.find((puzzle) => puzzle.id === 'station_locker')!

let events: GameEvent[] = []
let stopListening = () => {}

beforeEach(() => {
  setContent(realContent)
  events = []
  stopListening = onGameEvent((event) => events.push(event))
  game().newGame()
})

afterEach(() => stopListening())

describe('เริ่มเกมใหม่ด้วยข้อมูลจริง', () => {
  it('ได้ตั๋วรถไฟ เริ่มภารกิจแรก และอยู่ที่จุดเริ่มต้น', () => {
    expect(game().items).toEqual(['train_ticket'])
    expect(game().quests.prologue_arrival).toEqual({ status: 'active', done: [] })
    expect(game().location).toEqual({ mapId: 'station_platform', spawnId: 'start' })
    expect(events.map((event) => event.type)).toEqual(['item-added', 'quest-started', 'show-card'])
  })

  it('เริ่มเกมใหม่ซ้ำล้างสถานะเดิมทั้งหมด', () => {
    game().applyEffects([{ giveItem: 'letter_yui' }, { setFlag: 'phone_checked' }])
    game().newGame()
    expect(game().items).toEqual(['train_ticket'])
    expect(game().flags).toEqual({})
  })
})

describe('ภารกิจ Prologue', () => {
  it('HUD แสดงเป้าหมายถัดไป และซ่อนเป้าหมายที่ยังไม่ถึงเวลา', () => {
    const before = buildQuestViews(realContent.quests, game())[0]
    expect(before.objectives.map((objective) => objective.id)).toEqual(['read_letter', 'leave_station'])
    expect(currentObjective([before])?.objective?.id).toBe('read_letter')

    game().applyEffects([{ giveItem: 'letter_yui' }])
    const after = buildQuestViews(realContent.quests, game())[0]
    expect(after.objectives.map((objective) => [objective.id, objective.done])).toEqual([
      ['read_letter', true],
      ['open_locker', false],
      ['leave_station', false],
    ])
    expect(currentObjective([after])?.objective?.id).toBe('open_locker')
  })

  it('ทำครบทุกเป้าหมายแล้วภารกิจสำเร็จและตั้ง Flag ของ onComplete', () => {
    game().applyEffects([{ giveItem: 'letter_yui' }])
    game().solvePuzzle('station_locker')
    game().applyEffects([{ setFlag: 'visited.station_front' }])
    expect(game().quests.prologue_arrival.status).toBe('active')

    game().applyEffects([{ setFlag: 'phone_checked' }])
    expect(game().quests.prologue_arrival.status).toBe('completed')
    expect(game().flags['prologue.station_done']).toBe(true)
    expect(currentObjective(buildQuestViews(realContent.quests, game()))).toBeNull()
  })
})

describe('ปริศนาตู้ล็อกเกอร์', () => {
  it('ตรวจคำตอบและความครบของรหัส', () => {
    expect(isAnswerComplete(locker, '235')).toBe(false)
    expect(isAnswerComplete(locker, '2352')).toBe(true)
    expect(checkPuzzleAnswer(locker, '0000')).toBe(false)
    expect(checkPuzzleAnswer(locker, '2352')).toBe(true)
  })

  it('นับจำนวนครั้งที่ลองผิด', () => {
    game().recordPuzzleAttempt('station_locker')
    game().recordPuzzleAttempt('station_locker')
    expect(game().puzzles.station_locker).toEqual({ solved: false, attempts: 2 })
  })

  it('ไขได้แล้วได้รูปถ่าย เริ่มบทสนทนา และไขซ้ำไม่ให้ของซ้ำ', () => {
    game().recordPuzzleAttempt('station_locker')
    events = []
    game().solvePuzzle('station_locker')

    expect(game().puzzles.station_locker).toEqual({ solved: true, attempts: 1 })
    expect(game().items).toContain('torn_photo')
    expect(events).toEqual([
      { type: 'puzzle-solved', puzzleId: 'station_locker' },
      { type: 'item-added', itemId: 'torn_photo' },
      { type: 'start-dialogue', conversationId: 'station_locker_opened' },
      { type: 'objective-completed', questId: 'prologue_arrival', objectiveId: 'open_locker' },
    ])

    events = []
    game().solvePuzzle('station_locker')
    expect(events).toEqual([])
  })
})

describe('สมมติฐานบนกระดานสืบสวน', () => {
  const byId = (id: string) => realContent.hypotheses.find((entry) => entry.id === id)!

  it('หลักฐานครบ = มีหลักฐานสนับสนุน, บางชิ้น = เป็นไปได้, ไม่เกี่ยว = ไม่มีหลักฐาน', () => {
    const beenHere = byId('been_here')
    expect(evaluateHypothesis(beenHere, ['torn_photo', 'letter_yui'])).toBe('supported')
    expect(evaluateHypothesis(beenHere, ['letter_yui'])).toBe('plausible')
    expect(evaluateHypothesis(beenHere, ['phone_call_voice'])).toBe('unsupported')
    expect(evaluateHypothesis(beenHere, [])).toBe('unsupported')
  })

  it('สมมติฐานที่ต้องใช้หลักฐานของ Chapter ถัดไป ยังยืนยันไม่ได้', () => {
    expect(evaluateHypothesis(byId('caller_yui'), ['phone_call_voice', 'letter_yui'])).toBe('plausible')
  })

  it('หลักฐานที่ขัดแย้งมีน้ำหนักกว่าหลักฐานสนับสนุน', () => {
    const wrongNumber = byId('caller_wrong')
    expect(evaluateHypothesis(wrongNumber, ['phone_seven_rings'])).toBe('supported')
    expect(evaluateHypothesis(wrongNumber, ['phone_seven_rings', 'phone_call_voice'])).toBe('contradicted')
  })

  it('เก็บผลล่าสุดของแต่ละสมมติฐาน', () => {
    game().setHypothesisVerdict('been_here', 'plausible')
    game().setHypothesisVerdict('been_here', 'supported')
    expect(game().hypotheses).toEqual({ been_here: 'supported' })
  })
})

describe('formatPlayTime', () => {
  it('แสดงนาที:วินาที และเพิ่มชั่วโมงเมื่อเกิน 1 ชั่วโมง', () => {
    expect(formatPlayTime(0)).toBe('0:00')
    expect(formatPlayTime(65_400)).toBe('1:05')
    expect(formatPlayTime(3_725_000)).toBe('1:02:05')
  })
})
