import { useEffect, useState } from 'react'
import { getContent } from '../../engine/content/contentRegistry'
import { useMetaStore } from '../../engine/meta/metaStore'
import { latestSave, loadGame, type SaveSlot } from '../../engine/save/saveService'
import { useGameStore } from '../../engine/state/gameStore'
import { useDialogueStore } from '../../engine/story/dialogueStore'
import { useIsTouchDevice } from '../../hooks/useIsTouchDevice'
import { useT } from '../../hooks/useT'
import { buttonClass } from '../common/styles'
import { SaveSlotList } from './SaveSlotList'
import { SettingsControls } from './SettingsControls'

const GAME_TITLE = 'THE TOWN THAT FORGOT ME'
const GAME_TITLE_JP = '僕を忘れた町'

// หน้าย่อยของเมนูหลัก
type View = 'menu' | 'slots' | 'settings' | 'confirm-new'

type TitleScreenProps = {
  // เรียกเมื่อสถานะเกมพร้อมแล้ว (เริ่มใหม่หรือโหลด Save) ให้เริ่มฉากเกมได้
  onStart: () => void
}

export function TitleScreen({ onStart }: TitleScreenProps) {
  const t = useT()
  const isTouch = useIsTouchDevice()
  const [latest, setLatest] = useState<SaveSlot | null>(null)
  // false = ยังอ่านรายการ Save ไม่เสร็จ : ยังไม่แสดงปุ่ม เพื่อไม่ให้กดเริ่มเกมใหม่ทับ Save โดยไม่ได้ถามยืนยัน
  const [checked, setChecked] = useState(false)
  const [view, setView] = useState<View>('menu')
  const foundEndings = useMetaStore((state) => state.endings)
  const endings = getContent().endings

  useEffect(() => {
    let cancelled = false
    latestSave()
      .then((slot) => {
        if (!cancelled) setLatest(slot)
      })
      .catch((error: unknown) => console.error(error))
      .finally(() => {
        if (!cancelled) setChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const startNewGame = () => {
    const game = useGameStore.getState()
    useDialogueStore.getState().clearHistory()
    game.newGame()
    // เคยจบแบบวนกลับ : บทสนทนาบางส่วนของรอบใหม่จะเปลี่ยนไป
    const { loops } = useMetaStore.getState()
    if (loops > 0) game.applyEffects([{ setFlag: 'loop.count', value: loops }])
    onStart()
  }

  const continueGame = () => {
    if (!latest) return
    loadGame(latest.slotId)
      .then(onStart)
      .catch((error: unknown) => {
        console.error(error)
        setView('slots')
      })
  }

  const menuButton = `${buttonClass} w-full py-3 text-base`
  const backButton = (
    <button type="button" data-testid="title-back" onClick={() => setView('menu')} className={`${menuButton} mt-3`}>
      {t('ui.title.back')}
    </button>
  )

  return (
    <div
      data-testid="title-screen"
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 overflow-y-auto bg-[#05060a] p-4 text-neutral-100"
      style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <header className="text-center">
        <h1 className="font-mono text-2xl font-bold tracking-widest sm:text-4xl">{GAME_TITLE}</h1>
        <p className="mt-2 text-lg text-red-400">{GAME_TITLE_JP}</p>
      </header>

      {view === 'slots' && (
        <div className="w-[min(94vw,560px)]">
          <SaveSlotList canSave={false} onLoaded={onStart} />
          {backButton}
        </div>
      )}

      {view === 'settings' && (
        <div className="w-[min(94vw,560px)]">
          <SettingsControls />
          {backButton}
        </div>
      )}

      {/* มี Save อยู่แล้ว : เริ่มเกมใหม่จะเขียนทับช่องบันทึกอัตโนมัติ จึงถามก่อน */}
      {view === 'confirm-new' && (
        <div className="w-[min(94vw,360px)] text-center text-sm">
          <p data-testid="title-new-game-warning" className="mb-3">
            {t('ui.title.new_game_warning')}
          </p>
          <button type="button" data-testid="title-new-game-confirm" onClick={startNewGame} className={menuButton}>
            {t('ui.confirm')}
          </button>
          {backButton}
        </div>
      )}

      {view === 'menu' && checked && (
        <nav className="flex w-[min(94vw,280px)] flex-col gap-3">
          {latest && (
            <button type="button" data-testid="title-continue" onClick={continueGame} className={menuButton}>
              {t('ui.title.continue')}
            </button>
          )}
          <button
            type="button"
            data-testid="title-new-game"
            onClick={latest ? () => setView('confirm-new') : startNewGame}
            className={menuButton}
          >
            {t('ui.title.new_game')}
          </button>
          {latest && (
            <button type="button" data-testid="title-load" onClick={() => setView('slots')} className={menuButton}>
              {t('ui.title.load')}
            </button>
          )}
          <button type="button" data-testid="title-settings" onClick={() => setView('settings')} className={menuButton}>
            {t('ui.title.settings')}
          </button>
        </nav>
      )}

      {view === 'menu' && foundEndings.length > 0 && (
        <section data-testid="ending-gallery" className="w-[min(94vw,280px)] text-center text-sm">
          <h2 className="mb-1 text-xs text-neutral-400">
            {t('ui.title.endings', { found: foundEndings.length, total: endings.length })}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {endings.map((ending) => (
              <li
                key={ending.id}
                data-testid="ending-entry"
                data-ending={ending.id}
                data-found={foundEndings.includes(ending.id)}
                className={foundEndings.includes(ending.id) ? 'text-red-300' : 'text-neutral-600'}
              >
                {foundEndings.includes(ending.id) ? t(ending.name) : '? ? ?'}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* จอสัมผัสแนวตั้ง : ภาพเกมจะเล็ก จึงแนะนำให้หมุนจอ */}
      {isTouch && (
        <p data-testid="rotate-hint" className="hidden text-center text-xs text-neutral-400 portrait:block">
          {t('ui.title.rotate')}
        </p>
      )}
    </div>
  )
}
