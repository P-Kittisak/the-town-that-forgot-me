import type { Condition, GameState, QuestStatus } from './types'

export function questStatus(state: GameState, questId: string): QuestStatus {
  return state.quests[questId]?.status ?? 'inactive'
}

// ไม่ระบุเงื่อนไข = เป็นจริงเสมอ
export function evaluateCondition(condition: Condition | undefined, state: GameState): boolean {
  if (!condition) return true

  if ('flag' in condition) {
    const value = state.flags[condition.flag]
    if (condition.atLeast !== undefined || condition.atMost !== undefined) {
      const amount = typeof value === 'number' ? value : 0
      return amount >= (condition.atLeast ?? -Infinity) && amount <= (condition.atMost ?? Infinity)
    }
    return condition.equals === undefined ? Boolean(value) : value === condition.equals
  }
  if ('hasItem' in condition) return state.items.includes(condition.hasItem)
  if ('puzzleSolved' in condition) return state.puzzles[condition.puzzleSolved]?.solved === true
  if ('quest' in condition) return questStatus(state, condition.quest) === condition.status
  if ('hypothesis' in condition) return state.hypotheses[condition.hypothesis] === condition.verdict
  if ('not' in condition) return !evaluateCondition(condition.not, state)
  if ('all' in condition) return condition.all.every((item) => evaluateCondition(item, state))
  return condition.any.some((item) => evaluateCondition(item, state))
}
