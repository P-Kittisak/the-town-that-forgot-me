import type { Conversation, DialogueFile } from '../../types/dialogue'
import { validateDialogueFile } from './dialogueValidation'

const conversations = new Map<string, Conversation>()

export function registerDialogueFile(file: DialogueFile): void {
  const errors = validateDialogueFile(file)
  if (errors.length > 0) {
    throw new Error(`ไฟล์บทสนทนาไม่ถูกต้อง:\n${errors.join('\n')}`)
  }
  for (const [id, conversation] of Object.entries(file.conversations)) {
    conversations.set(id, conversation)
  }
}

export function getConversation(id: string): Conversation | undefined {
  return conversations.get(id)
}

export function clearDialogueRegistry(): void {
  conversations.clear()
}
