import { getWorld } from '../state/worldBridge'
import { useUiStore } from '../ui/uiStore'
import { AUTO_SLOT, saveGame } from './saveService'

const DELAY_MS = 400

let timer: ReturnType<typeof setTimeout> | null = null
// แจ้งว่าบันทึกไม่สำเร็จครั้งเดียวต่อการเปิดเกม 1 ครั้ง (เช่น Browser ปิดการเก็บข้อมูลไว้) ไม่แจ้งซ้ำทุกแผนที่
let failureReported = false

function saveNow(): void {
  if (!getWorld()) return
  saveGame(AUTO_SLOT).catch((error: unknown) => {
    console.error(error)
    if (failureReported) return
    failureReported = true
    useUiStore.getState().pushToast('toast.save_failed')
  })
}

// ขอให้บันทึกอัตโนมัติ : คำขอที่มาติดกันจะรวมเป็นการบันทึกครั้งเดียว
// ไม่บันทึกถ้าฉากเกมไม่ได้ทำงานอยู่ (เช่น อยู่หน้าเมนูหลัก)
export function requestAutosave(): void {
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    saveNow()
  }, DELAY_MS)
}

// บันทึกทันทีโดยไม่รอ : ใช้ตอนผู้เล่นสลับแอปหรือซ่อนแท็บ
// เพราะ Browser บนมือถืออาจปิดหน้าเกมทิ้งโดยไม่บอกล่วงหน้า
export function flushAutosave(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  saveNow()
}
