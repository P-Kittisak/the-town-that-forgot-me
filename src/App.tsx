import { useEffect, useRef, useState } from 'react'
import { audio } from './engine/audio/audioEngine'
import { flushAutosave } from './engine/save/autosave'
import { AUTO_SLOT, saveGame } from './engine/save/saveService'
import { registerWorld } from './engine/state/worldBridge'
import { useDialogueStore } from './engine/story/dialogueStore'
import { useUiStore } from './engine/ui/uiStore'
import { loadGameData } from './services/dataLoader'
import { Hud } from './ui/hud/Hud'
import { TitleScreen } from './ui/menus/TitleScreen'

// loading = กำลังโหลดข้อมูลเกม, title = หน้าเมนูหลัก, playing = ฉากเกมทำงานอยู่
type Status = 'loading' | 'title' | 'playing' | 'error'

// ตัวเกม (Phaser) เป็นส่วนที่ใหญ่ที่สุดของโปรแกรม จึงแยกโหลดต่างหาก หน้าเมนูหลักจะได้ขึ้นเร็ว
// เรียกซ้ำได้ : Browser โหลดจริงครั้งเดียว
const loadGameModule = () => import('./game/createGame')

// ข้อความนี้แสดงตอนโหลดไฟล์แปลภาษาไม่ได้ จึงใช้ระบบแปลภาษาไม่ได้
const LOAD_ERROR = 'โหลดข้อมูลเกมไม่สำเร็จ / Failed to load game data'

function App() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<Status>('loading')

  useEffect(() => {
    let cancelled = false
    loadGameData()
      .then(() => {
        if (cancelled) return
        setStatus('title')
        // เริ่มโหลดตัวเกมไว้ล่วงหน้าระหว่างที่ผู้เล่นอยู่หน้าเมนูหลัก
        loadGameModule().catch((error: unknown) => console.error(error))
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Browser ให้เล่นเสียงได้หลังผู้เล่นกดครั้งแรกเท่านั้น
  useEffect(() => {
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // ผู้เล่นขอกลับหน้าเมนูหลัก : บันทึกอัตโนมัติก่อน แล้วปิดทุกอย่างของรอบการเล่นนี้
  // ฉากเกมจะถูกทำลายเมื่อสถานะเปลี่ยน
  useEffect(
    () =>
      useUiStore.subscribe((state) => {
        if (!state.titleRequested) return
        state.clearTitleRequest()
        saveGame(AUTO_SLOT)
          .catch((error: unknown) => console.error(error))
          .finally(() => {
            // ตัดการเชื่อมต่อกับฉากเกมทันที ไม่รอให้ Phaser ทำลายฉากในเฟรมถัดไป
            registerWorld(null)
            useUiStore.getState().reset()
            useDialogueStore.getState().end()
            audio.setAmbience('none')
            setStatus('title')
          })
      }),
    [],
  )

  // สร้างฉากเกมเมื่อเริ่มเล่น ตำแหน่งเริ่มอ่านจากสถานะเกมที่หน้าเมนูหลักเตรียมไว้
  useEffect(() => {
    if (status !== 'playing') return
    let cancelled = false
    let destroy: (() => void) | null = null

    loadGameModule()
      .then(({ createGame }) => {
        if (cancelled || !containerRef.current) return
        const game = createGame(containerRef.current)
        destroy = () => game.destroy(true)
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) setStatus('error')
      })

    return () => {
      cancelled = true
      destroy?.()
    }
  }, [status])

  // ซ่อนแท็บหรือสลับแอป : พักเสียงไว้ จะได้ไม่เล่นเสียงและกินแบตเตอรี่ตอนไม่ได้เล่น
  // และบันทึกอัตโนมัติทันที เผื่อ Browser ปิดหน้าเกมทิ้งระหว่างที่ไม่ได้เปิดดู
  useEffect(() => {
    const onVisibility = () => {
      audio.setSuspended(document.hidden)
      if (document.hidden) flushAutosave()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} id="game-container" className="h-full w-full" />
      {status === 'title' && <TitleScreen onStart={() => setStatus('playing')} />}
      {status === 'playing' && <Hud />}
      {status === 'error' && (
        <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-red-300">
          {LOAD_ERROR}
        </p>
      )}
    </div>
  )
}

export default App
