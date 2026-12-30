import type { ReactNode } from 'react'
import { useT } from '../../hooks/useT'

type PanelProps = {
  title: string
  testId: string
  onClose?: () => void
  children: ReactNode
}

// กรอบหน้าต่างกลางจอที่ใช้ร่วมกันทุกเมนู
export function Panel({ title, testId, onClose, children }: PanelProps) {
  const t = useT()

  return (
    <div
      data-testid={testId}
      className="pointer-events-auto absolute inset-0 grid place-items-center bg-black/65 p-2"
    >
      <section className="flex max-h-full w-[min(96vw,760px)] flex-col rounded border-2 border-neutral-300/80 bg-neutral-950 text-neutral-100">
        <header className="flex items-center justify-between gap-3 border-b border-neutral-700 px-4 py-2">
          <h2 className="text-lg font-bold">{title}</h2>
          {onClose && (
            <button
              type="button"
              data-testid="panel-close"
              aria-label={t('ui.close')}
              onClick={onClose}
              className="rounded border border-neutral-600 px-3 py-1 text-sm hover:bg-neutral-800"
            >
              ✕
            </button>
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </section>
    </div>
  )
}
