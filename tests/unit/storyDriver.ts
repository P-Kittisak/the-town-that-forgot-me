import { expect } from 'vitest'
import { getMemory, setContent } from '../../src/engine/content/contentRegistry'
import { onGameEvent } from '../../src/engine/state/gameEvents'
import { useGameStore } from '../../src/engine/state/gameStore'
import type { GameEvent } from '../../src/engine/state/types'
import { clearDialogueRegistry, registerDialogueFile } from '../../src/engine/story/dialogueRegistry'
import { useDialogueStore } from '../../src/engine/story/dialogueStore'
import type { WorldPosition } from '../../src/types/world'
import { realContent, realDialogues } from './realContent'

// ตัวขับเนื้อเรื่องสำหรับ Test : เล่นเกมผ่านระบบบทสนทนาและสถานะเกมโดยไม่มีฉากเกม
// ทำหน้าที่แทนตัวต่อเหตุการณ์และฉากเกมจริง ในส่วนที่มีผลกับเนื้อเรื่อง
//   - เริ่มบทสนทนาที่ถูกสั่งจาก Effect
//   - เปลี่ยนแผนที่ : ตั้ง Flag visited.<แผนที่> เหมือนที่ฉากเกมทำเมื่อเข้าแผนที่
//   - เข้าและออกจากความทรงจำ : จำและคืนตำแหน่งเดิม

export const game = () => useGameStore.getState()
export const dialogue = () => useDialogueStore.getState()

export type StoryRun = {
  events: GameEvent[]
  // แผนที่ที่ผู้เล่นอยู่ตอนนี้
  mapId: () => string
  stop: () => void
}

export function startStory(): StoryRun {
  setContent(realContent)
  clearDialogueRegistry()
  realDialogues.forEach(registerDialogueFile)
  dialogue().end()

  const events: GameEvent[] = []

  const enter = (position: WorldPosition) => {
    game().setLocation(position)
    game().applyEffects([{ setFlag: `visited.${position.mapId}` }])
  }

  const stop = onGameEvent((event) => {
    events.push(event)
    switch (event.type) {
      case 'start-dialogue':
        dialogue().start(event.conversationId)
        break
      case 'travel':
        enter(event.position)
        break
      case 'enter-memory': {
        const memory = getMemory(event.memoryId)
        if (!memory) throw new Error(`ไม่มีความทรงจำ ${event.memoryId}`)
        game().setMemoryReturn(game().location)
        enter({ mapId: memory.mapId, spawnId: memory.spawnId })
        break
      }
      case 'leave-memory': {
        const back = event.to ?? game().memoryReturn
        if (!back) throw new Error('ออกจากความทรงจำโดยไม่มีที่ให้กลับ')
        game().setMemoryReturn(null)
        enter(back)
        break
      }
      default:
        break
    }
  })

  game().newGame()
  enter(realContent.newGame.location)
  return { events, mapId: () => game().location.mapId, stop }
}

// อ่านบทสนทนาที่เปิดอยู่จนจบ ; picks คือ id ของตัวเลือกที่จะเลือกตามลำดับที่เจอ (ไม่ระบุเลือกข้อแรก)
export function readToEnd(picks: string[] = []): void {
  const remaining = [...picks]
  for (let guard = 0; guard < 80 && dialogue().node; guard++) {
    dialogue().markRevealed()
    const { choices } = dialogue()
    if (choices.length > 0) {
      const wanted = remaining.shift()
      const index = wanted ? choices.findIndex((choice) => choice.text.endsWith(`.${wanted}`)) : 0
      if (index < 0) {
        throw new Error(`ไม่มีตัวเลือก "${wanted}" ; ที่มีคือ ${choices.map((choice) => choice.text).join(', ')}`)
      }
      dialogue().choose(index)
    } else {
      dialogue().confirm()
    }
  }
  expect(dialogue().node, 'บทสนทนาต้องจบ').toBeNull()
  expect(remaining, 'ตัวเลือกที่ระบุต้องถูกใช้ครบ').toEqual([])
}

// ตรวจสอบวัตถุหรือคุยกับตัวละคร แล้วอ่านจนจบ
export function talk(conversationId: string, picks: string[] = []): void {
  expect(dialogue().start(conversationId), `เริ่ม ${conversationId}`).toBe(true)
  readToEnd(picks)
}

// ไขปริศนา แล้วอ่านบทสนทนาที่ตามมา
export function solve(puzzleId: string): void {
  game().solvePuzzle(puzzleId)
  readToEnd()
}

// เดินผ่านทางออกไปแผนที่อื่น (ฉากเกมจริงเป็นผู้ตั้ง Flag นี้)
export function walkTo(run: StoryRun, mapId: string): void {
  game().applyEffects([{ travel: { mapId } }])
  expect(run.mapId()).toBe(mapId)
}

export const questStatus = (questId: string) => game().quests[questId]?.status ?? 'inactive'
export const flagValue = (name: string) => game().flags[name]
