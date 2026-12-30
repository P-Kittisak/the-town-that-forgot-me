import { useAudioStore } from '../engine/audio/audioStore'
import { useLocalizationStore, type Language } from '../engine/localization/localizationStore'
import { writeSetting } from '../engine/save/saveService'
import { useTouchSettings, type TouchSize } from '../engine/ui/touchSettings'
import { AUDIO_SETTING, LANGUAGE_SETTING, TOUCH_SIZE_SETTING } from './dataLoader'

// เปลี่ยนภาษาและจำไว้ใช้ครั้งหน้า ; จำไม่สำเร็จก็ยังเปลี่ยนภาษาในรอบนี้ได้
export function changeLanguage(language: Language): void {
  useLocalizationStore.getState().setLanguage(language)
  writeSetting(LANGUAGE_SETTING, language).catch((error: unknown) => {
    console.warn('บันทึกการตั้งค่าภาษาไม่สำเร็จ', error)
  })
}

// เปลี่ยนระดับเสียง / ปิดเสียง และจำไว้ใช้ครั้งหน้า
export function changeAudio(change: { volume?: number; muted?: boolean }): void {
  const store = useAudioStore.getState()
  if (change.volume !== undefined) store.setVolume(change.volume)
  if (change.muted !== undefined) store.setMuted(change.muted)
  const { volume, muted } = useAudioStore.getState()
  writeSetting(AUDIO_SETTING, { volume, muted }).catch((error: unknown) => {
    console.warn('บันทึกการตั้งค่าเสียงไม่สำเร็จ', error)
  })
}

// เปลี่ยนขนาดปุ่มบนจอสัมผัส และจำไว้ใช้ครั้งหน้า
export function changeTouchSize(size: TouchSize): void {
  useTouchSettings.getState().setSize(size)
  writeSetting(TOUCH_SIZE_SETTING, size).catch((error: unknown) => {
    console.warn('บันทึกการตั้งค่าขนาดปุ่มไม่สำเร็จ', error)
  })
}
