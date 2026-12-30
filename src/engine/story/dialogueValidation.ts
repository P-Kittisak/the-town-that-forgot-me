import type { DialogueFile } from '../../types/dialogue'

// คืนรายการข้อผิดพลาดของไฟล์บทสนทนา (ว่าง = ใช้ได้)
export function validateDialogueFile(file: DialogueFile): string[] {
  const errors: string[] = []

  for (const [conversationId, conversation] of Object.entries(file.conversations)) {
    const { nodes, start } = conversation
    const hasNode = (id: string) => Object.hasOwn(nodes, id)

    if (typeof start === 'string') {
      if (!hasNode(start)) errors.push(`${conversationId}: ไม่มี Node เริ่มต้น "${start}"`)
    } else {
      if (start.length === 0 || start[start.length - 1].if) {
        errors.push(`${conversationId}: กฎเริ่มต้นข้อสุดท้ายต้องไม่มีเงื่อนไข`)
      }
      for (const rule of start) {
        if (!hasNode(rule.node)) {
          errors.push(`${conversationId}: กฎเริ่มต้นชี้ไป Node "${rule.node}" ที่ไม่มี`)
        }
      }
    }

    for (const [nodeId, node] of Object.entries(nodes)) {
      const where = `${conversationId}.${nodeId}`
      if (!node.text) errors.push(`${where}: ไม่มี text`)

      // next เป็นชื่อ Node หรือรายการกฎก็ได้ : รวมเป็นรายการชื่อ Node ปลายทางเพื่อตรวจ
      const nextTargets = (Array.isArray(node.next) ? node.next.map((rule) => rule.node) : [node.next])
        .filter((target): target is string => typeof target === 'string' && target !== '')
      if (Array.isArray(node.next) && (node.next.length === 0 || node.next[node.next.length - 1].if)) {
        errors.push(`${where}: กฎของ next ข้อสุดท้ายต้องไม่มีเงื่อนไข`)
      }

      if (node.choices && node.choices.length > 0) {
        if (nextTargets.length > 0) errors.push(`${where}: มีทั้ง choices และ next`)
        if (node.choices.every((choice) => choice.if)) {
          errors.push(`${where}: ต้องมีตัวเลือกที่ไม่มีเงื่อนไขอย่างน้อย 1 ข้อ`)
        }
        node.choices.forEach((choice, index) => {
          if (!choice.text) errors.push(`${where}: ตัวเลือกที่ ${index + 1} ไม่มี text`)
          if (choice.next && !hasNode(choice.next)) {
            errors.push(`${where}: ตัวเลือกที่ ${index + 1} ชี้ไป Node "${choice.next}" ที่ไม่มี`)
          }
        })
      } else {
        for (const target of nextTargets) {
          if (!hasNode(target)) errors.push(`${where}: next ชี้ไป Node "${target}" ที่ไม่มี`)
        }
      }
    }
  }

  return errors
}
