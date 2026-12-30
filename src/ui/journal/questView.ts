import type { QuestDef } from '../../engine/content/types'
import { evaluateCondition } from '../../engine/state/conditions'
import type { GameState } from '../../engine/state/types'

export type ObjectiveView = { id: string; text: string; done: boolean }
export type QuestView = {
  id: string
  title: string
  description: string
  completed: boolean
  objectives: ObjectiveView[]
}

// ภารกิจที่ผู้เล่นรับแล้ว พร้อมเป้าหมายที่มองเห็นได้ในตอนนี้ เรียงตามลำดับในข้อมูลเกม
export function buildQuestViews(quests: readonly QuestDef[], state: GameState): QuestView[] {
  const views: QuestView[] = []
  for (const quest of quests) {
    const progress = state.quests[quest.id]
    if (!progress) continue
    views.push({
      id: quest.id,
      title: quest.title,
      description: quest.description,
      completed: progress.status === 'completed',
      objectives: quest.objectives
        .map((objective) => ({
          id: objective.id,
          text: objective.text,
          done: progress.done.includes(objective.id),
          visible: evaluateCondition(objective.visibleWhen, state),
        }))
        // เป้าหมายที่ทำเสร็จแล้วแสดงเสมอ แม้เงื่อนไขการมองเห็นจะไม่เป็นจริงแล้ว
        .filter((objective) => objective.done || objective.visible)
        .map(({ id, text, done }) => ({ id, text, done })),
    })
  }
  return views
}

// ภารกิจที่กำลังทำอยู่และเป้าหมายถัดไป สำหรับแสดงย่อบน HUD
export function currentObjective(
  views: readonly QuestView[],
): { quest: QuestView; objective: ObjectiveView | undefined } | null {
  const quest = views.find((view) => !view.completed)
  if (!quest) return null
  return { quest, objective: quest.objectives.find((objective) => !objective.done) }
}
