import type { PuzzleDef } from '../content/types'

// คำตอบของปริศนาแต่ละประเภท : code = ข้อความตัวเลข, sequence = id ของแผ่นตามลำดับ
export type PuzzleAnswer = string | readonly string[]

// ตรวจคำตอบของปริศนา ; เพิ่มประเภทปริศนาใหม่ให้เพิ่ม case ที่นี่
export function checkPuzzleAnswer(puzzle: PuzzleDef, answer: PuzzleAnswer): boolean {
  switch (puzzle.type) {
    case 'code':
      return answer === puzzle.solution
    case 'sequence':
      return (
        Array.isArray(answer) &&
        answer.length === puzzle.solution.length &&
        puzzle.solution.every((id, index) => answer[index] === id)
      )
  }
}

// คำตอบพร้อมให้ตรวจหรือยัง (เช่น ใส่รหัสครบทุกหลัก)
export function isAnswerComplete(puzzle: PuzzleDef, answer: PuzzleAnswer): boolean {
  switch (puzzle.type) {
    case 'code':
      return answer.length === puzzle.length
    case 'sequence':
      return answer.length === puzzle.items.length
  }
}

// สลับแผ่นที่ตำแหน่ง index กับแผ่นถัดไปตามทิศ (-1 = ขึ้น, 1 = ลง) ; เลื่อนไม่ได้คืนลำดับเดิม
export function moveSequenceItem(order: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) return [...order]
  const next = [...order]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
