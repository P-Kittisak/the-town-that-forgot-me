import { useCallback, useEffect } from 'react'
import { getCard, getContent } from '../../engine/content/contentRegistry'
import { useGameStore } from '../../engine/state/gameStore'
import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { formatPlayTime } from '../common/format'
import { buttonClass } from '../common/styles'

// สรุปการเล่นที่แสดงในฉากจบ Chapter
function ChapterSummary() {
  const t = useT()
  const items = useGameStore((state) => state.items)
  const hypotheses = useGameStore((state) => state.hypotheses)
  const playTimeMs = useGameStore((state) => state.playTimeMs)

  // นับเฉพาะที่ผู้เล่นทำได้ ไม่แสดงจำนวนทั้งหมด เพราะหลักฐานบางชิ้นได้เพียงอย่างใดอย่างหนึ่งตามที่เลือก
  const evidenceIds = getContent()
    .items.filter((item) => item.category === 'evidence')
    .map((item) => item.id)
  const found = evidenceIds.filter((id) => items.includes(id)).length

  const rows: [string, string][] = [
    [t('ui.card.evidence'), String(found)],
    [t('ui.card.hypotheses'), String(Object.keys(hypotheses).length)],
    [t('ui.card.play_time'), formatPlayTime(playTimeMs)],
  ]

  return (
    <dl data-testid="card-summary" className="mx-auto grid w-fit grid-cols-2 gap-x-6 gap-y-1 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-right text-neutral-400">{label}</dt>
          <dd className="text-left font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ฉากเต็มจอสำหรับเปิดและจบ Chapter
export function CardOverlay({ cardId }: { cardId: string }) {
  const t = useT()
  const card = getCard(cardId)
  const closeCard = useUiStore((state) => state.closeCard)
  const requestTitle = useUiStore((state) => state.requestTitle)

  const dismiss = useCallback(() => {
    closeCard()
    useGameStore.getState().applyEffects(card?.onDismiss)
  }, [card, closeCard])

  // ฉากเปิดกดปุ่มใดก็ได้เพื่อไปต่อ ; ฉากจบต้องเลือกจากปุ่มบนจอ
  useEffect(() => {
    if (card?.kind !== 'title') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (['KeyE', 'Space', 'Enter', 'Escape'].includes(event.code)) dismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [card, dismiss])

  if (!card) return null
  const isTitle = card.kind === 'title'

  return (
    <div
      data-testid="chapter-card"
      data-card={card.id}
      data-kind={card.kind}
      onClick={isTitle ? dismiss : undefined}
      className={`pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-[#05060a] p-6 text-center text-neutral-100 ${
        isTitle ? 'cursor-pointer' : ''
      }`}
    >
      <p className="font-mono text-sm tracking-[0.4em] text-red-400">{t(card.heading)}</p>
      <h2 className="font-mono text-3xl font-bold tracking-widest sm:text-5xl">{t(card.title)}</h2>
      {card.subtitle && <p className="text-lg text-neutral-300">{t(card.subtitle)}</p>}

      {card.lines && (
        <div className="flex max-w-xl flex-col gap-2 text-sm leading-relaxed text-neutral-300">
          {card.lines.map((line) => (
            <p key={line}>{t(line)}</p>
          ))}
        </div>
      )}

      {isTitle ? (
        <p className="animate-pulse text-xs text-neutral-500">{t('ui.card.continue')}</p>
      ) : (
        <>
          <ChapterSummary />
          <div className="flex flex-wrap justify-center gap-3">
            {/* ฉากจบของเกมไม่มีให้เล่นต่อ กลับเมนูหลักอย่างเดียว */}
            {card.kind === 'ending' && (
              <button type="button" data-testid="card-explore" onClick={dismiss} className={buttonClass}>
                {t('ui.card.keep_exploring')}
              </button>
            )}
            <button
              type="button"
              data-testid="card-title"
              onClick={requestTitle}
              className={buttonClass}
            >
              {t('ui.card.back_to_title')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
