import { useState } from 'react'
import { getContent, getItem } from '../../engine/content/contentRegistry'
import type { ItemDef } from '../../engine/content/types'
import { evaluateHypothesis, MAX_SELECTED_EVIDENCE } from '../../engine/investigation/hypothesis'
import { evaluateCondition } from '../../engine/state/conditions'
import { useGameStore } from '../../engine/state/gameStore'
import type { Verdict } from '../../engine/state/types'
import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { Panel } from '../common/Panel'
import { buttonClass, selectableClass } from '../common/styles'

const VERDICT_COLOR: Record<Verdict, string> = {
  supported: 'text-emerald-300',
  plausible: 'text-amber-300',
  unsupported: 'text-neutral-400',
  contradicted: 'text-red-400',
}

// กระดานสืบสวน : เลือกข้อสันนิษฐาน 1 ข้อ กับหลักฐานประกอบ แล้วให้เกมบอกว่าหลักฐานรองรับแค่ไหน
// ผลไม่ได้บอกว่าข้อไหนคือความจริงของเรื่อง
export function BoardPanel() {
  const t = useT()
  const closePanel = useUiStore((state) => state.closePanel)
  const state = useGameStore()
  const [hypothesisId, setHypothesisId] = useState<string | null>(null)
  const [selectedEvidence, setSelectedEvidence] = useState<string[]>([])
  const [result, setResult] = useState<{ hypothesisId: string; verdict: Verdict } | null>(null)

  const evidence = state.items
    .map((id) => getItem(id))
    .filter((item): item is ItemDef => item?.category === 'evidence')
  const hypotheses = getContent().hypotheses.filter((hypothesis) =>
    evaluateCondition(hypothesis.availableWhen, state),
  )
  const chosen = hypotheses.find((hypothesis) => hypothesis.id === hypothesisId)

  const toggleEvidence = (id: string) => {
    setResult(null)
    setSelectedEvidence((current) => {
      if (current.includes(id)) return current.filter((entry) => entry !== id)
      if (current.length >= MAX_SELECTED_EVIDENCE) return current
      return [...current, id]
    })
  }

  const pickHypothesis = (id: string) => {
    setResult(null)
    setHypothesisId(id)
  }

  const evaluate = () => {
    if (!chosen) return
    const verdict = evaluateHypothesis(chosen, selectedEvidence)
    state.setHypothesisVerdict(chosen.id, verdict)
    setResult({ hypothesisId: chosen.id, verdict })
  }

  const resultHypothesis = result && hypotheses.find((entry) => entry.id === result.hypothesisId)

  return (
    <Panel title={t('ui.board.title')} testId="board-panel" onClose={closePanel}>
      <div className="grid gap-4 sm:grid-cols-2">
        <section>
          <h3 className="mb-2 text-sm font-bold text-neutral-400">
            {t('ui.board.evidence', { max: MAX_SELECTED_EVIDENCE })}
          </h3>
          {evidence.length === 0 && (
            <p className="text-sm text-neutral-400">{t('ui.board.no_evidence')}</p>
          )}
          <ul className="flex flex-col gap-1">
            {evidence.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid="board-evidence"
                  data-item={item.id}
                  aria-pressed={selectedEvidence.includes(item.id)}
                  onClick={() => toggleEvidence(item.id)}
                  className={selectableClass(selectedEvidence.includes(item.id))}
                >
                  {t(item.name)}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold text-neutral-400">{t('ui.board.hypotheses')}</h3>
          <ul className="flex flex-col gap-1">
            {hypotheses.map((hypothesis) => {
              const last = state.hypotheses[hypothesis.id]
              return (
                <li key={hypothesis.id}>
                  <button
                    type="button"
                    data-testid="board-hypothesis"
                    data-hypothesis={hypothesis.id}
                    aria-pressed={hypothesis.id === hypothesisId}
                    onClick={() => pickHypothesis(hypothesis.id)}
                    className={selectableClass(hypothesis.id === hypothesisId)}
                  >
                    {t(hypothesis.statement)}
                    {last && (
                      <span className={`block text-xs ${VERDICT_COLOR[last]}`}>
                        {t(`ui.board.verdict.${last}`)}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <button
          type="button"
          data-testid="board-evaluate"
          disabled={!chosen || selectedEvidence.length === 0}
          onClick={evaluate}
          className={buttonClass}
        >
          {t('ui.board.evaluate')}
        </button>

        <div
          data-testid="board-result"
          data-verdict={result?.verdict ?? ''}
          className="min-h-20 rounded border border-neutral-700 bg-black/40 p-3 text-sm leading-relaxed"
        >
          {result && resultHypothesis ? (
            <>
              <p className={`mb-1 font-bold ${VERDICT_COLOR[result.verdict]}`}>
                {t(`ui.board.verdict.${result.verdict}`)}
              </p>
              <p>
                {t(
                  resultHypothesis.feedback[result.verdict] ??
                    `hypothesis.generic.${result.verdict}`,
                )}
              </p>
            </>
          ) : (
            <span className="text-neutral-400">{t('ui.board.pick')}</span>
          )}
        </div>
      </div>
    </Panel>
  )
}
