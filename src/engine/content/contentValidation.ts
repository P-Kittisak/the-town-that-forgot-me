import type { DialogueFile } from '../../types/dialogue'
import type { Condition, Effect } from '../state/types'
import { ITEM_CATEGORIES, type GameContent } from './types'

// ตรวจว่าข้อมูลเกมอ้างถึงกันถูกต้อง (ไอเทม ภารกิจ ปริศนา บทสนทนา) ; คืนรายการข้อผิดพลาด
export function validateContent(content: GameContent, dialogues: DialogueFile[]): string[] {
  const errors: string[] = []

  const itemIds = new Set(content.items.map((item) => item.id))
  const questIds = new Set(content.quests.map((quest) => quest.id))
  const puzzleIds = new Set(content.puzzles.map((puzzle) => puzzle.id))
  const hypothesisIds = new Set(content.hypotheses.map((hypothesis) => hypothesis.id))
  const cardIds = new Set(content.cards.map((card) => card.id))
  const memoryIds = new Set(content.memories.map((memory) => memory.id))
  const conversationIds = new Set(dialogues.flatMap((file) => Object.keys(file.conversations)))

  const duplicates = (kind: string, ids: string[]) => {
    const seen = new Set<string>()
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${kind} id ซ้ำ : "${id}"`)
      seen.add(id)
    }
  }
  duplicates('ไอเทม', content.items.map((item) => item.id))
  duplicates('ภารกิจ', content.quests.map((quest) => quest.id))
  duplicates('ปริศนา', content.puzzles.map((puzzle) => puzzle.id))
  duplicates('สมมติฐาน', content.hypotheses.map((hypothesis) => hypothesis.id))
  duplicates('ฉากเปิด / จบ', content.cards.map((card) => card.id))

  const checkCondition = (condition: Condition | undefined, where: string) => {
    if (!condition) return
    if ('hasItem' in condition && !itemIds.has(condition.hasItem)) {
      errors.push(`${where}: เงื่อนไขอ้างไอเทม "${condition.hasItem}" ที่ไม่มี`)
    } else if ('puzzleSolved' in condition && !puzzleIds.has(condition.puzzleSolved)) {
      errors.push(`${where}: เงื่อนไขอ้างปริศนา "${condition.puzzleSolved}" ที่ไม่มี`)
    } else if ('quest' in condition && !questIds.has(condition.quest)) {
      errors.push(`${where}: เงื่อนไขอ้างภารกิจ "${condition.quest}" ที่ไม่มี`)
    } else if ('hypothesis' in condition && !hypothesisIds.has(condition.hypothesis)) {
      errors.push(`${where}: เงื่อนไขอ้างสมมติฐาน "${condition.hypothesis}" ที่ไม่มี`)
    } else if ('not' in condition) {
      checkCondition(condition.not, where)
    } else if ('all' in condition) {
      condition.all.forEach((item) => checkCondition(item, where))
    } else if ('any' in condition) {
      condition.any.forEach((item) => checkCondition(item, where))
    }
  }

  const checkEffects = (effects: readonly Effect[] | undefined, where: string) => {
    for (const effect of effects ?? []) {
      if ('giveItem' in effect && !itemIds.has(effect.giveItem)) {
        errors.push(`${where}: ให้ไอเทม "${effect.giveItem}" ที่ไม่มี`)
      } else if ('removeItem' in effect && !itemIds.has(effect.removeItem)) {
        errors.push(`${where}: ลบไอเทม "${effect.removeItem}" ที่ไม่มี`)
      } else if ('startQuest' in effect && !questIds.has(effect.startQuest)) {
        errors.push(`${where}: เริ่มภารกิจ "${effect.startQuest}" ที่ไม่มี`)
      } else if ('openPuzzle' in effect && !puzzleIds.has(effect.openPuzzle)) {
        errors.push(`${where}: เปิดปริศนา "${effect.openPuzzle}" ที่ไม่มี`)
      } else if ('startDialogue' in effect && !conversationIds.has(effect.startDialogue)) {
        errors.push(`${where}: เริ่มบทสนทนา "${effect.startDialogue}" ที่ไม่มี`)
      } else if ('showCard' in effect && !cardIds.has(effect.showCard)) {
        errors.push(`${where}: แสดงฉาก "${effect.showCard}" ที่ไม่มี`)
      } else if ('travel' in effect && !effect.travel.mapId) {
        errors.push(`${where}: travel ไม่ได้ระบุแผนที่`)
      } else if ('enterMemory' in effect && !memoryIds.has(effect.enterMemory)) {
        errors.push(`${where}: เข้าความทรงจำ "${effect.enterMemory}" ที่ไม่มี`)
      }
    }
  }

  if (!content.newGame.location.mapId) errors.push('newGame: ไม่ได้กำหนดแผนที่เริ่มต้น')
  checkEffects(content.newGame.effects, 'newGame')

  for (const item of content.items) {
    if (!ITEM_CATEGORIES.includes(item.category)) {
      errors.push(`ไอเทม ${item.id}: ไม่รู้จักหมวด "${item.category}"`)
    }
  }

  for (const quest of content.quests) {
    if (quest.objectives.length === 0) errors.push(`ภารกิจ ${quest.id}: ไม่มีเป้าหมาย`)
    duplicates(`เป้าหมายของภารกิจ ${quest.id}`, quest.objectives.map((objective) => objective.id))
    for (const objective of quest.objectives) {
      const where = `ภารกิจ ${quest.id}.${objective.id}`
      checkCondition(objective.completeWhen, where)
      checkCondition(objective.visibleWhen, where)
    }
    checkEffects(quest.onComplete, `ภารกิจ ${quest.id}`)
  }

  for (const puzzle of content.puzzles) {
    const where = `ปริศนา ${puzzle.id}`
    if (puzzle.type === 'code') {
      if (puzzle.solution.length !== puzzle.length) {
        errors.push(`${where}: คำตอบยาว ${puzzle.solution.length} หลัก ไม่ตรงกับ length ${puzzle.length}`)
      }
      if (!/^\d+$/.test(puzzle.solution)) errors.push(`${where}: คำตอบต้องเป็นตัวเลขล้วน`)
    } else {
      const itemIdsOfPuzzle = puzzle.items.map((item) => item.id)
      duplicates(`แผ่นของ${where}`, itemIdsOfPuzzle)
      const sameItems =
        puzzle.solution.length === itemIdsOfPuzzle.length &&
        [...puzzle.solution].sort().join() === [...itemIdsOfPuzzle].sort().join()
      if (!sameItems) errors.push(`${where}: คำตอบต้องใช้แผ่นทุกแผ่นแผ่นละครั้ง`)
      // ลำดับตั้งต้นต้องยังไม่ใช่คำตอบ ไม่อย่างนั้นกดยืนยันได้เลย
      if (sameItems && puzzle.solution.join() === itemIdsOfPuzzle.join()) {
        errors.push(`${where}: ลำดับตั้งต้นเป็นคำตอบอยู่แล้ว`)
      }
    }
    for (const clue of puzzle.clues) {
      if (!itemIds.has(clue)) errors.push(`${where}: เบาะแสอ้างไอเทม "${clue}" ที่ไม่มี`)
    }
    checkEffects(puzzle.onSolve, where)
  }

  // หลักฐานของสมมติฐานอ้างไอเทมที่ยังไม่มีในเกมได้ (หลักฐานของ Chapter ถัดไป) จึงไม่ตรวจ
  for (const hypothesis of content.hypotheses) {
    const where = `สมมติฐาน ${hypothesis.id}`
    if (hypothesis.supporting.length === 0) errors.push(`${where}: ไม่มีหลักฐานสนับสนุน`)
    checkCondition(hypothesis.availableWhen, where)
  }

  for (const card of content.cards) checkEffects(card.onDismiss, `ฉาก ${card.id}`)

  duplicates('ความทรงจำ', content.memories.map((memory) => memory.id))
  duplicates('ฉากจบ', content.endings.map((ending) => ending.id))
  content.endings.forEach((ending, index) => {
    const where = `ฉากจบ ${ending.id}`
    if (!cardIds.has(ending.card)) errors.push(`${where}: ใช้ฉาก "${ending.card}" ที่ไม่มี`)
    checkCondition(ending.requires, where)
    // ฉากจบสุดท้ายต้องไม่มีเงื่อนไข เกมจะได้มีฉากจบเสมอ
    if (index === content.endings.length - 1 && ending.requires) {
      errors.push(`${where}: ฉากจบสุดท้ายในรายการต้องไม่มีเงื่อนไข`)
    }
  })

  for (const file of dialogues) {
    for (const [conversationId, conversation] of Object.entries(file.conversations)) {
      if (typeof conversation.start !== 'string') {
        conversation.start.forEach((rule) => checkCondition(rule.if, `บทสนทนา ${conversationId}`))
      }
      for (const [nodeId, node] of Object.entries(conversation.nodes)) {
        const where = `บทสนทนา ${conversationId}.${nodeId}`
        if (Array.isArray(node.next)) node.next.forEach((rule) => checkCondition(rule.if, where))
        checkEffects(node.effects, where)
        checkEffects(node.afterEffects, where)
        for (const choice of node.choices ?? []) {
          checkCondition(choice.if, where)
          checkEffects(choice.effects, where)
        }
      }
    }
  }

  return errors
}

// Key คำแปลทั้งหมดที่ข้อมูลเกมใช้ (สำหรับ Test ตรวจว่ามีคำแปลครบทุกภาษา)
export function collectTextKeys(content: GameContent, dialogues: DialogueFile[]): string[] {
  const keys = new Set<string>()

  for (const item of content.items) keys.add(item.name).add(item.description)
  for (const quest of content.quests) {
    keys.add(quest.title).add(quest.description)
    for (const objective of quest.objectives) keys.add(objective.text)
  }
  for (const puzzle of content.puzzles) {
    keys.add(puzzle.title).add(puzzle.instructions).add(puzzle.failText)
    if (puzzle.type === 'sequence') for (const item of puzzle.items) keys.add(item.label)
  }
  for (const ending of content.endings) keys.add(ending.name)
  for (const card of content.cards) {
    keys.add(card.heading).add(card.title)
    if (card.subtitle) keys.add(card.subtitle)
    for (const line of card.lines ?? []) keys.add(line)
  }
  for (const hypothesis of content.hypotheses) {
    keys.add(hypothesis.statement)
    for (const text of Object.values(hypothesis.feedback)) keys.add(text)
  }
  for (const file of dialogues) {
    for (const conversation of Object.values(file.conversations)) {
      for (const node of Object.values(conversation.nodes)) {
        keys.add(node.text)
        if (node.speaker) keys.add(node.speaker)
        for (const choice of node.choices ?? []) keys.add(choice.text)
      }
    }
  }

  return [...keys]
}
