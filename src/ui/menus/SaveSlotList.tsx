import { useCallback, useEffect, useState } from 'react'
import { getEnding } from '../../engine/content/contentRegistry'
import { useLocalizationStore } from '../../engine/localization/localizationStore'
import {
  AUTO_SLOT,
  deleteSave,
  listSaves,
  loadGame,
  MANUAL_SLOTS,
  saveGame,
  type SaveSlot,
} from '../../engine/save/saveService'
import { useT } from '../../hooks/useT'
import { formatPlayTime } from '../common/format'
import { buttonClass } from '../common/styles'

type SaveSlotListProps = {
  // true = แสดงปุ่มบันทึกของช่องที่ผู้เล่นบันทึกเองได้ (ใช้ระหว่างเล่น)
  canSave: boolean
  onLoaded?: () => void
}

// การกระทำที่ทำให้ข้อมูลหาย ต้องให้ผู้เล่นยืนยันก่อน
type Pending = { slotId: string; action: 'overwrite' | 'delete' }

export function SaveSlotList({ canSave, onLoaded }: SaveSlotListProps) {
  const t = useT()
  const language = useLocalizationStore((state) => state.language)
  const [slots, setSlots] = useState<SaveSlot[] | null>(null)
  const [error, setError] = useState(false)
  // true = อ่านที่เก็บ Save ไม่ได้เลย (เช่น Browser ปิดการเก็บข้อมูลไว้)
  const [unavailable, setUnavailable] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)

  const refresh = useCallback(() => {
    listSaves()
      .then(setSlots)
      .catch((reason: unknown) => {
        console.error(reason)
        setSlots([])
        setUnavailable(true)
      })
  }, [])

  useEffect(refresh, [refresh])

  // ทำงานกับช่อง Save แล้วอ่านรายการใหม่ ; ผิดพลาดให้แสดงข้อความ
  const run = (work: Promise<unknown>, after?: () => void) => {
    setError(false)
    setPending(null)
    work
      .then(() => {
        refresh()
        after?.()
      })
      .catch((reason: unknown) => {
        console.error(reason)
        setError(true)
      })
  }

  const save = (slot: SaveSlot) => {
    if (slot.save || slot.corrupted) setPending({ slotId: slot.slotId, action: 'overwrite' })
    else run(saveGame(slot.slotId))
  }

  const confirm = () => {
    if (!pending) return
    run(pending.action === 'overwrite' ? saveGame(pending.slotId) : deleteSave(pending.slotId))
  }

  const label = (slotId: string) =>
    slotId === AUTO_SLOT
      ? t('ui.save.auto')
      : t('ui.save.slot', { number: MANUAL_SLOTS.indexOf(slotId as (typeof MANUAL_SLOTS)[number]) + 1 })

  // ชื่อฉากจบ ถ้า Save นี้เล่นจบแล้ว
  const endingOf = (slot: SaveSlot) => {
    const endingId = slot.save?.state.flags['ending.reached']
    const ending = typeof endingId === 'string' ? getEnding(endingId) : undefined
    return ending ? t('ui.save.finished', { ending: t(ending.name) }) : null
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" data-testid="save-error" className="text-sm text-red-400">
          {t('ui.save.load_failed')}
        </p>
      )}

      {unavailable && (
        <p role="alert" data-testid="save-unavailable" className="text-sm text-red-400">
          {t('ui.save.unavailable')}
        </p>
      )}

      {(slots ?? []).map((slot) => {
        const confirming = pending?.slotId === slot.slotId ? pending.action : null
        const hasData = slot.save !== null || slot.corrupted
        return (
          <div
            key={slot.slotId}
            data-testid="save-slot"
            data-slot={slot.slotId}
            data-filled={slot.save !== null}
            data-corrupted={slot.corrupted}
            className="flex flex-wrap items-center justify-between gap-3 rounded border border-neutral-700 bg-black/40 px-3 py-2"
          >
            <div className="min-w-0 text-sm">
              <div className="font-bold">{label(slot.slotId)}</div>
              {slot.save ? (
                <div className="text-xs text-neutral-300">
                  <div>{t(`map.${slot.save.state.location.mapId}`)}</div>
                  <div>
                    {new Date(slot.save.savedAt).toLocaleString(language)} ·{' '}
                    {t('ui.save.play_time', { time: formatPlayTime(slot.save.state.playTimeMs) })}
                  </div>
                  {endingOf(slot) && <div className="text-red-300">{endingOf(slot)}</div>}
                </div>
              ) : (
                <div className="text-xs text-neutral-500">
                  {t(slot.corrupted ? 'ui.save.corrupted' : 'ui.save.empty')}
                </div>
              )}
            </div>

            {confirming ? (
              <div className="flex shrink-0 items-center gap-2 text-xs">
                <span data-testid="save-slot-question">
                  {t(confirming === 'overwrite' ? 'ui.save.confirm_overwrite' : 'ui.save.confirm_delete')}
                </span>
                <button type="button" data-testid="save-slot-confirm" onClick={confirm} className={buttonClass}>
                  {t('ui.confirm')}
                </button>
                <button
                  type="button"
                  data-testid="save-slot-cancel"
                  onClick={() => setPending(null)}
                  className={buttonClass}
                >
                  {t('ui.cancel')}
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 gap-2">
                {canSave && slot.slotId !== AUTO_SLOT && (
                  <button
                    type="button"
                    data-testid="save-slot-save"
                    onClick={() => save(slot)}
                    className={buttonClass}
                  >
                    {t('ui.save.action.save')}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="save-slot-load"
                  disabled={slot.save === null}
                  onClick={() => run(loadGame(slot.slotId), onLoaded)}
                  className={buttonClass}
                >
                  {t('ui.save.action.load')}
                </button>
                <button
                  type="button"
                  data-testid="save-slot-delete"
                  disabled={!hasData}
                  onClick={() => setPending({ slotId: slot.slotId, action: 'delete' })}
                  className={buttonClass}
                >
                  {t('ui.save.action.delete')}
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
