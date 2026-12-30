import type { GameEvent } from '../state/types'

// เสียงทั้งหมดของเกมสังเคราะห์ด้วย Web Audio API ในโฟลเดอร์นี้ ไม่ใช้ไฟล์เสียงจากที่อื่น

export const SOUND_IDS = [
  'blip', // เปลี่ยนบรรทัดบทสนทนา, กดปุ่มตัวเลข
  'open', // เปิดหน้าต่าง
  'close', // ปิดหน้าต่าง
  'item', // ได้รับไอเทม
  'objective', // เป้าหมายภารกิจสำเร็จ
  'quest', // ภารกิจสำเร็จ
  'solve', // ไขปริศนาได้
  'fail', // คำตอบปริศนาผิด
  'save', // บันทึกเกม
  'card', // ฉากเปิด / จบ Chapter
  'step', // เสียงฝีเท้า
  'door', // เปลี่ยนแผนที่
  'phone', // โทรศัพท์ดัง
  'train', // รถไฟออกจากสถานี
  'bell', // ระฆังวัด
  'memory', // เข้าหรือออกจากความทรงจำ
] as const
export type SoundId = (typeof SOUND_IDS)[number]

export const AMBIENCE_IDS = [
  'none',
  'station',
  'town',
  'temple',
  'house',
  'underground',
  'memory',
] as const
export type AmbienceId = (typeof AMBIENCE_IDS)[number]

export const isSoundId = (value: string): value is SoundId =>
  (SOUND_IDS as readonly string[]).includes(value)

// เสียงที่เล่นเมื่อเกิดเหตุการณ์ของเกม ; ไม่มีเสียงคืน null
export function soundForEvent(event: GameEvent): SoundId | null {
  switch (event.type) {
    case 'item-added':
      return 'item'
    case 'objective-completed':
      return 'objective'
    case 'quest-completed':
      return 'quest'
    case 'puzzle-solved':
      return 'solve'
    case 'show-card':
    case 'ending-reached':
      return 'card'
    case 'enter-memory':
    case 'leave-memory':
      return 'memory'
    case 'game-saved':
      return event.auto ? null : 'save'
    case 'play-sound':
      return isSoundId(event.soundId) ? event.soundId : null
    default:
      return null
  }
}

// แปลงระดับเสียงที่ผู้เล่นตั้ง (0 ถึง 1) เป็นค่า Gain : ใช้เส้นโค้งกำลังสองให้การเลื่อนฟังสม่ำเสมอ
export function volumeToGain(volume: number, muted: boolean): number {
  if (muted) return 0
  const clamped = Math.min(1, Math.max(0, volume))
  return clamped * clamped
}
