import type { GameContent } from '../content/types'
import { evaluateCondition } from './conditions'
import type { Effect, GameEvent, GameState } from './types'

export type StepResult = { state: GameState; events: GameEvent[] }

// จำนวนรอบสูงสุดที่ให้ผลของภารกิจส่งต่อกันเป็นทอด กันข้อมูลที่เขียนวนกลับหาตัวเอง
const MAX_CASCADE = 20

// ผลของ Effect 1 ตัว ; ไม่แก้ state เดิม คืน state ใหม่
function applyEffect(state: GameState, effect: Effect, content: GameContent): StepResult {
  if ('setFlag' in effect) {
    const value = effect.value ?? true
    if (state.flags[effect.setFlag] === value) return { state, events: [] }
    return { state: { ...state, flags: { ...state.flags, [effect.setFlag]: value } }, events: [] }
  }

  if ('addFlag' in effect) {
    const current = state.flags[effect.addFlag]
    const next = (typeof current === 'number' ? current : 0) + (effect.amount ?? 1)
    return { state: { ...state, flags: { ...state.flags, [effect.addFlag]: next } }, events: [] }
  }

  if ('giveItem' in effect) {
    const itemId = effect.giveItem
    if (state.items.includes(itemId)) return { state, events: [] }
    if (!content.items.some((item) => item.id === itemId)) {
      console.error(`ไม่มีไอเทม "${itemId}" ในข้อมูลเกม`)
      return { state, events: [] }
    }
    return {
      state: { ...state, items: [...state.items, itemId] },
      events: [{ type: 'item-added', itemId }],
    }
  }

  if ('removeItem' in effect) {
    if (!state.items.includes(effect.removeItem)) return { state, events: [] }
    return {
      state: { ...state, items: state.items.filter((id) => id !== effect.removeItem) },
      events: [],
    }
  }

  if ('startQuest' in effect) {
    const questId = effect.startQuest
    if (state.quests[questId]) return { state, events: [] }
    if (!content.quests.some((quest) => quest.id === questId)) {
      console.error(`ไม่มีภารกิจ "${questId}" ในข้อมูลเกม`)
      return { state, events: [] }
    }
    return {
      state: { ...state, quests: { ...state.quests, [questId]: { status: 'active', done: [] } } },
      events: [{ type: 'quest-started', questId }],
    }
  }

  if ('openPuzzle' in effect) {
    return { state, events: [{ type: 'open-puzzle', puzzleId: effect.openPuzzle }] }
  }

  if ('startDialogue' in effect) {
    return { state, events: [{ type: 'start-dialogue', conversationId: effect.startDialogue }] }
  }

  if ('playSound' in effect) {
    return { state, events: [{ type: 'play-sound', soundId: effect.playSound }] }
  }

  if ('showCard' in effect) {
    return { state, events: [{ type: 'show-card', cardId: effect.showCard }] }
  }

  if ('travel' in effect) {
    return { state, events: [{ type: 'travel', position: effect.travel }] }
  }

  if ('enterMemory' in effect) {
    if (!content.memories.some((memory) => memory.id === effect.enterMemory)) {
      console.error(`ไม่มีความทรงจำ "${effect.enterMemory}" ในข้อมูลเกม`)
      return { state, events: [] }
    }
    return { state, events: [{ type: 'enter-memory', memoryId: effect.enterMemory }] }
  }

  if ('leaveMemory' in effect) {
    return { state, events: [{ type: 'leave-memory', to: effect.to }] }
  }

  // ฉากจบแรกในรายการที่เงื่อนไขเป็นจริง ; ข้อมูลเกมต้องมีฉากจบสุดท้ายที่ไม่มีเงื่อนไขไว้รองรับ
  const ending = content.endings.find((entry) => evaluateCondition(entry.requires, state))
  if (!ending) {
    console.error('ไม่มีฉากจบที่เงื่อนไขเป็นจริง')
    return { state, events: [] }
  }
  return {
    state: { ...state, flags: { ...state.flags, 'ending.reached': ending.id } },
    events: [{ type: 'ending-reached', endingId: ending.id }],
  }
}

// ตรวจภารกิจที่กำลังทำ : เป้าหมายไหนเงื่อนไขเป็นจริงแล้วให้สำเร็จ ครบทุกเป้าหมายให้ภารกิจสำเร็จ
// คืน Effect ของภารกิจที่เพิ่งสำเร็จ (onComplete) ให้ผู้เรียกนำไปทำต่อ
function advanceQuests(
  state: GameState,
  content: GameContent,
): StepResult & { followUp: Effect[] } {
  let next = state
  const events: GameEvent[] = []
  const followUp: Effect[] = []

  for (const quest of content.quests) {
    const progress = next.quests[quest.id]
    if (!progress || progress.status !== 'active') continue

    const done = [...progress.done]
    for (const objective of quest.objectives) {
      if (done.includes(objective.id)) continue
      if (evaluateCondition(objective.completeWhen, next)) {
        done.push(objective.id)
        events.push({ type: 'objective-completed', questId: quest.id, objectiveId: objective.id })
      }
    }
    if (done.length === progress.done.length) continue

    const completed = quest.objectives.every((objective) => done.includes(objective.id))
    next = {
      ...next,
      quests: { ...next.quests, [quest.id]: { status: completed ? 'completed' : 'active', done } },
    }
    if (completed) {
      events.push({ type: 'quest-completed', questId: quest.id })
      followUp.push(...(quest.onComplete ?? []))
    }
  }

  return { state: next, events, followUp }
}

// ทำ Effect ทั้งชุด แล้วตรวจภารกิจต่อจนไม่มีอะไรเปลี่ยน
export function runEffects(
  state: GameState,
  effects: readonly Effect[],
  content: GameContent,
): StepResult {
  let current = state
  const events: GameEvent[] = []
  let pending: Effect[] = [...effects]

  for (let round = 0; round < MAX_CASCADE; round++) {
    for (const effect of pending) {
      const result = applyEffect(current, effect, content)
      current = result.state
      events.push(...result.events)
    }

    const quests = advanceQuests(current, content)
    current = quests.state
    events.push(...quests.events)
    pending = quests.followUp
    if (pending.length === 0 && quests.events.length === 0) return { state: current, events }
  }

  console.error('ผลของภารกิจส่งต่อกันเกินจำนวนรอบที่กำหนด ตรวจข้อมูลภารกิจว่าวนกลับหาตัวเองหรือไม่')
  return { state: current, events }
}
