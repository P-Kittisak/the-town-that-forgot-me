import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadGame, saveGame, setSaveStorage } from '../../src/engine/save/saveService'
import { MemorySaveStorage } from '../../src/engine/save/saveStorage'
import { selectGameState } from '../../src/engine/state/gameStore'
import { dialogue, flagValue, game, startStory, type StoryRun } from './storyDriver'
import { BASE, CHAPTERS, playWholeGame, setRun, type Route } from './storyPlay'

// ทดสอบทุกเส้นทางเนื้อเรื่อง : เล่นทั้งเกมด้วยทุกชุดของตัวเลือก แล้วเทียบฉากจบกับกติกาที่เขียนแยกไว้ตรงนี้

type Final = Route['final']

// ค่าที่ควรได้จากเส้นทางหนึ่ง คำนวณจากกติกาของเนื้อเรื่องโดยไม่พึ่งข้อมูลเกม
function expected(route: Omit<Route, 'final'>) {
  const truthLevel =
    1 + // ไดอารี่ของแม่
    1 + // สมุดเฝ้ายาม
    (route.phone === 'why' ? 1 : 0) +
    1 + // วิดีโอ
    (route.otherRen === 'ask' ? 1 : 0) +
    2 // บันทึกแกนกลาง
  const yuiTrust = route.kindToYui ? 2 : 0
  const hinaTrust = (route.hinaFirst === 'believe' ? 1 : 0) + (route.hinaSecond === 'gentle' ? 1 : 0)
  const memoryIntegrity = 1 + (route.phone === 'refuse' ? 1 : route.phone === 'agree' ? -1 : 0) + 1

  const finals: Final[] = ['truth', 'stay']
  if (yuiTrust >= 2) finals.push('promise')
  if (route.otherRen === 'doubt') finals.push('other')

  const endingFor = (final: Final) => {
    if (final === 'stay') return 'loop'
    if (final === 'promise') return 'promise'
    if (final === 'other') return 'other'
    return route.secrets && truthLevel >= 6 ? 'player' : 'morning'
  }

  return { truthLevel, yuiTrust, hinaTrust, memoryIntegrity, secretEvidence: route.secrets ? 6 : 0, finals, endingFor }
}

// ทุกชุดของตัวเลือกที่มีในเกม (ยกเว้นคำตอบสุดท้าย ซึ่งขึ้นกับตัวเลือกก่อนหน้า)
function everyRoute(): Omit<Route, 'final'>[] {
  const routes: Omit<Route, 'final'>[] = []
  for (const firstCall of ['choice_answer', 'choice_ignore'] as const)
    for (const hinaFirst of ['believe', 'doubt'] as const)
      for (const hinaSecond of ['gentle', 'press'] as const)
        for (const phone of ['why', 'refuse', 'agree'] as const)
          for (const otherRen of ['deny', 'doubt', 'ask'] as const)
            for (const kindToYui of [true, false])
              for (const secrets of [true, false])
                routes.push({ firstCall, hinaFirst, hinaSecond, phone, otherRen, kindToYui, secrets })
  return routes
}

let run: StoryRun

function restart() {
  run?.stop()
  run = startStory()
  setRun(run)
}

beforeEach(restart)
afterEach(() => run.stop())

describe('ทุกเส้นทางเนื้อเรื่อง', () => {
  it('ทุกชุดของตัวเลือกเล่นจบได้ ได้ฉากจบและตัวแปรเนื้อเรื่องตรงตามกติกา', () => {
    const routes = everyRoute()
    expect(routes).toHaveLength(288)

    const endings = new Map<string, number>()
    let games = 0

    for (const route of routes) {
      const rule = expected(route)
      for (const final of rule.finals) {
        restart()
        const label = JSON.stringify({ ...route, final })
        const ending = playWholeGame({ ...route, final })
        games++

        expect(ending, label).toBe(rule.endingFor(final))
        expect(flagValue('truthLevel'), label).toBe(rule.truthLevel)
        expect(flagValue('yuiTrust') ?? 0, label).toBe(rule.yuiTrust)
        expect(flagValue('hinaTrust') ?? 0, label).toBe(rule.hinaTrust)
        expect(flagValue('memoryIntegrity'), label).toBe(rule.memoryIntegrity)
        expect(flagValue('secretEvidence') ?? 0, label).toBe(rule.secretEvidence)
        // เล่นจบแล้วทุกภารกิจต้องสำเร็จ ไม่มีภารกิจค้าง
        expect(Object.values(game().quests).every((quest) => quest.status === 'completed'), label).toBe(true)
        expect(dialogue().node, label).toBeNull()
        endings.set(ending, (endings.get(ending) ?? 0) + 1)
      }
    }

    // ทุกฉากจบไปถึงได้จริง และจำนวนเกมที่เล่นตรงกับที่คำนวณไว้
    expect([...endings.keys()].sort()).toEqual(['loop', 'morning', 'other', 'player', 'promise'])
    expect(games).toBe(816)
  })

  it('คำตอบสุดท้ายที่ต้องมีเงื่อนไข เลือกไม่ได้ถ้าเส้นทางไม่ถึง', () => {
    // ไม่ได้ใจดีกับยุย : ไม่มีทางเลือกคำสัญญา
    expect(() => playWholeGame({ ...BASE, kindToYui: false, final: 'promise' })).toThrow('promise')
    restart()
    // ไม่ได้ลังเลต่อหน้าเร็นอีกคน : ไม่มีทางเลือกยกที่ให้เขา
    expect(() => playWholeGame({ ...BASE, otherRen: 'ask', final: 'other' })).toThrow('other')
  })
})

describe('บันทึกและโหลดได้ทุกช่วงของเกม', () => {
  const route: Route = { ...BASE, secrets: true, phone: 'why', otherRen: 'ask', kindToYui: true, final: 'truth' }

  beforeEach(() => setSaveStorage(new MemorySaveStorage()))

  it('บันทึกแล้วโหลดคั่นทุกบท เกมยังเล่นต่อจนจบและได้ฉากจบเดิม', async () => {
    for (const [index, playChapter] of CHAPTERS.entries()) {
      playChapter(route)
      const before = selectGameState(game())
      await saveGame('slot1', 1000 + index)

      // เริ่มเกมใหม่ทับสถานะ แล้วโหลดกลับ : ต้องได้สถานะเดิมทุกช่อง
      game().newGame()
      expect(selectGameState(game())).not.toEqual(before)
      await loadGame('slot1')
      expect(selectGameState(game()), `หลังบทที่ ${index}`).toEqual(before)
    }
    expect(flagValue('ending.reached')).toBe('player')
  })

  it('บันทึกระหว่างอยู่ในความทรงจำ โหลดแล้วยังออกจากความทรงจำกลับไปที่เดิมได้', async () => {
    for (const playChapter of CHAPTERS.slice(0, 2)) playChapter(route)

    // Chapter 2 จนถึงตอนที่เข้าไปในความทรงจำของบ้าน
    for (const id of ['ch1_grave', 'ch1_house_door', 'ch2_family_photo', 'ch2_table', 'ch2_shoes', 'ch2_drawer']) {
      expect(dialogue().start(id), id).toBe(true)
      while (dialogue().node) {
        dialogue().markRevealed()
        dialogue().confirm()
      }
    }
    game().solvePuzzle('house_drawer')
    while (dialogue().node) {
      dialogue().markRevealed()
      dialogue().confirm()
    }
    expect(dialogue().start('ch2_family_photo')).toBe(true)
    while (dialogue().node) {
      dialogue().markRevealed()
      dialogue().confirm()
    }
    expect(run.mapId()).toBe('memory_house')
    const returnTo = game().memoryReturn
    expect(returnTo?.mapId).toBe('house_interior')

    await saveGame('slot2', 5000)
    game().newGame()
    await loadGame('slot2')

    expect(run.mapId()).toBe('memory_house')
    expect(game().memoryReturn).toEqual(returnTo)
    game().applyEffects([{ leaveMemory: true }])
    expect(run.mapId()).toBe('house_interior')
    expect(game().memoryReturn).toBeNull()
  })
})
