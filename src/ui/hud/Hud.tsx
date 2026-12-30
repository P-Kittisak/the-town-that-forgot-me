import { useEffect, useState } from 'react'
import { getContent } from '../../engine/content/contentRegistry'
import { useGameStore } from '../../engine/state/gameStore'
import { useDialogueStore } from '../../engine/story/dialogueStore'
import { useUiStore, type Panel } from '../../engine/ui/uiStore'
import { useIsTouchDevice } from '../../hooks/useIsTouchDevice'
import { useT } from '../../hooks/useT'
import { DialogueBox } from '../dialogue/DialogueBox'
import { InventoryPanel } from '../inventory/InventoryPanel'
import { BoardPanel } from '../investigation/BoardPanel'
import { JournalPanel } from '../journal/JournalPanel'
import { CardOverlay } from '../menus/CardOverlay'
import { buildQuestViews, currentObjective } from '../journal/questView'
import { MenuPanel } from '../menus/MenuPanel'
import { PuzzlePanel } from '../puzzle/PuzzlePanel'
import { Toasts } from './Toasts'
import { TouchControls } from './TouchControls'

const PANEL_BUTTONS: { panel: Panel; label: string }[] = [
  { panel: 'inventory', label: 'ui.hud.inventory' },
  { panel: 'journal', label: 'ui.hud.journal' },
  { panel: 'board', label: 'ui.hud.board' },
  { panel: 'menu', label: 'ui.hud.menu' },
]

// ปุ่มลัดเปิดหน้าต่าง ; ใช้ event.code จึงใช้ได้แม้แป้นพิมพ์เป็นภาษาไทย
const PANEL_BY_CODE: Record<string, Panel> = {
  KeyI: 'inventory',
  KeyJ: 'journal',
  KeyB: 'board',
  Escape: 'menu',
}

// ภารกิจปัจจุบันและเป้าหมายถัดไปแบบย่อ
function QuestTracker() {
  const t = useT()
  const state = useGameStore()
  const current = currentObjective(buildQuestViews(getContent().quests, state))
  if (!current) return <div />

  return (
    <div
      data-testid="quest-tracker"
      className="max-w-[55%] rounded bg-black/55 px-2 py-1 text-xs text-white"
    >
      <div className="font-bold text-red-300">{t(current.quest.title)}</div>
      {current.objective && (
        <div data-testid="quest-tracker-objective">{t(current.objective.text)}</div>
      )}
    </div>
  )
}

const AUTOSAVE_VISIBLE_MS = 1800

// เครื่องหมายเล็กๆ ที่ขึ้นชั่วครู่เมื่อเกมบันทึกอัตโนมัติ
function AutosaveIndicator() {
  const t = useT()
  const count = useUiStore((state) => state.autosaveCount)
  const [shownFor, setShownFor] = useState(0)

  useEffect(() => {
    if (count === 0) return
    const timer = window.setTimeout(() => setShownFor(count), AUTOSAVE_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [count])

  // แสดงตั้งแต่มีการบันทึกครั้งใหม่ จนกว่าตัวจับเวลาของครั้งนั้นจะครบ
  if (count === shownFor) return null
  return (
    <span data-testid="autosave-indicator" className="animate-pulse text-xs text-neutral-300">
      ● {t('ui.hud.autosaved')}
    </span>
  )
}

function OpenPanel({ panel }: { panel: Panel }) {
  switch (panel) {
    case 'inventory':
      return <InventoryPanel />
    case 'journal':
      return <JournalPanel />
    case 'board':
      return <BoardPanel />
    case 'menu':
      return <MenuPanel />
  }
}

// ชั้น UI ที่วางทับฉากเกม
export function Hud() {
  const t = useT()
  const isTouch = useIsTouchDevice()
  const inDialogue = useDialogueStore((state) => state.node !== null)
  const panel = useUiStore((state) => state.panel)
  const puzzleId = useUiStore((state) => state.puzzleId)
  const cardId = useUiStore((state) => state.cardId)
  const autosaves = useUiStore((state) => state.autosaveCount)
  // อยู่ในแผนที่ที่เป็น Memory Fragment หรือไม่ (ดูจากแผนที่ปัจจุบัน ไม่ขึ้นกับว่าเข้ามาทางไหน)
  const inMemory = useGameStore((state) =>
    getContent().memories.some((memory) => memory.mapId === state.location.mapId),
  )
  const togglePanel = useUiStore((state) => state.togglePanel)

  // ลำดับการแสดง : บทสนทนา > ฉาก Chapter > ปริศนา > หน้าต่างเมนู
  // สิ่งที่ถูกสั่งเปิดระหว่างบทสนทนาจะแสดงเมื่อบทสนทนาจบ
  const showCard = !inDialogue && cardId !== null
  const showPuzzle = !inDialogue && !showCard && puzzleId !== null
  const showPanel = !inDialogue && !showCard && !showPuzzle && panel !== null
  const free = !inDialogue && !showCard && !showPuzzle && !showPanel

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return
      const ui = useUiStore.getState()
      // บทสนทนาและฉาก Chapter รับปุ่มเอง
      if (useDialogueStore.getState().node || ui.cardId !== null) return

      if (ui.puzzleId !== null) {
        if (event.code === 'Escape') ui.closePuzzle()
        return
      }
      if (ui.panel !== null) {
        // Esc หรือปุ่มลัดของหน้าต่างเดิม = ปิด ; ปุ่มลัดของหน้าต่างอื่น = สลับไปหน้าต่างนั้น
        if (event.code === 'Escape') ui.closePanel()
        else if (PANEL_BY_CODE[event.code]) ui.togglePanel(PANEL_BY_CODE[event.code])
        return
      }
      const target = PANEL_BY_CODE[event.code]
      if (target) ui.openPanel(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div
      data-testid="hud"
      data-autosaves={autosaves}
      className="safe-area pointer-events-none absolute inset-0 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-2 p-2">
          <QuestTracker />
          <nav className="flex shrink-0 flex-wrap justify-end gap-1">
            {PANEL_BUTTONS.map(({ panel: target, label }) => (
              <button
                key={target}
                type="button"
                data-testid={`hud-${target}`}
                disabled={inDialogue || showPuzzle || showCard}
                onClick={(event) => {
                  // ไม่ให้ปุ่มค้าง Focus : ไม่อย่างนั้น Space / Enter ที่กดเพื่อตรวจสอบจะไปกดปุ่มนี้ซ้ำ
                  event.currentTarget.blur()
                  togglePanel(target)
                }}
                className="pointer-events-auto rounded border border-white/30 bg-black/60 px-2 py-1 text-xs font-bold text-white disabled:opacity-40"
              >
                {t(label)}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex justify-end px-2">
          <AutosaveIndicator />
        </div>
        {inMemory && (
          <p
            data-testid="memory-banner"
            className="mb-1 text-center font-mono text-xs tracking-[0.4em] text-purple-300"
          >
            {t('ui.memory.banner')}
          </p>
        )}
        <Toasts />
      </div>

      {inDialogue && <DialogueBox />}
      {free &&
        (isTouch ? (
          <TouchControls />
        ) : (
          <p data-testid="controls-hint" className="p-2 text-xs whitespace-pre-wrap text-white/60">
            {t('ui.hint.controls')}
          </p>
        ))}

      {showCard && <CardOverlay cardId={cardId} />}
      {showPuzzle && <PuzzlePanel puzzleId={puzzleId} />}
      {showPanel && <OpenPanel panel={panel} />}
    </div>
  )
}
