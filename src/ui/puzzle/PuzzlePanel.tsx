import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { audio } from '../../engine/audio/audioEngine'
import { getItem, getPuzzle } from '../../engine/content/contentRegistry'
import type { CodePuzzleDef, PuzzleDef, SequencePuzzleDef } from '../../engine/content/types'
import {
  checkPuzzleAnswer,
  isAnswerComplete,
  moveSequenceItem,
  type PuzzleAnswer,
} from '../../engine/puzzle/puzzleEngine'
import { useGameStore } from '../../engine/state/gameStore'
import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { Panel } from '../common/Panel'
import { buttonClass } from '../common/styles'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']

// event.code ของปุ่มตัวเลข (แถวบนและ Numpad) -> ตัวเลข ; ใช้ code เพื่อให้พิมพ์ได้แม้แป้นพิมพ์เป็นภาษาไทย
function digitFromCode(code: string): string | null {
  const match = /^(?:Digit|Numpad)(\d)$/.exec(code)
  return match ? match[1] : null
}

// ส่งคำตอบ : ถูก -> ปิดหน้าต่างแล้วทำผลของปริศนา ; ผิด -> นับครั้งและคืน false
function submitAnswer(puzzle: PuzzleDef, answer: PuzzleAnswer): boolean {
  const game = useGameStore.getState()
  if (checkPuzzleAnswer(puzzle, answer)) {
    useUiStore.getState().closePuzzle()
    game.solvePuzzle(puzzle.id)
    return true
  }
  game.recordPuzzleAttempt(puzzle.id)
  audio.play('fail')
  return false
}

type PuzzleFrameProps = {
  puzzle: PuzzleDef
  failed: boolean
  canSubmit: boolean
  onSubmit: () => void
  children: ReactNode
}

// ส่วนที่ปริศนาทุกประเภทใช้ร่วมกัน : คำสั่ง, เบาะแสที่ผู้เล่นมี, ข้อความเมื่อตอบผิด, ปุ่มยืนยัน
function PuzzleFrame({ puzzle, failed, canSubmit, onSubmit, children }: PuzzleFrameProps) {
  const t = useT()
  const closePuzzle = useUiStore((state) => state.closePuzzle)
  const ownedItems = useGameStore((state) => state.items)
  const attempts = useGameStore((state) => state.puzzles[puzzle.id]?.attempts ?? 0)
  const ownedClues = puzzle.clues.filter((id) => ownedItems.includes(id))

  return (
    <Panel title={t(puzzle.title)} testId="puzzle-panel" onClose={closePuzzle}>
      <p className="mb-3 text-sm whitespace-pre-wrap">{t(puzzle.instructions)}</p>

      <section className="mb-3 rounded border border-neutral-700 bg-black/40 p-3 text-sm">
        <h3 className="mb-1 font-bold text-neutral-400">{t('ui.puzzle.clues')}</h3>
        {ownedClues.length === 0 ? (
          <p className="text-neutral-400">{t('ui.puzzle.no_clues')}</p>
        ) : (
          <ul data-testid="puzzle-clues" className="list-inside list-disc">
            {ownedClues.map((id) => (
              <li key={id}>{t(getItem(id)?.name ?? id)}</li>
            ))}
          </ul>
        )}
        {ownedClues.length > 0 && ownedClues.length < puzzle.clues.length && (
          <p className="mt-1 text-neutral-400">{t('ui.puzzle.missing_clues')}</p>
        )}
      </section>

      {children}

      <p data-testid="puzzle-feedback" className="my-2 min-h-5 text-center text-sm text-red-400">
        {failed ? t(puzzle.failText) : ''}
      </p>

      <div className="flex items-center justify-between gap-3">
        <span data-testid="puzzle-attempts" className="text-xs text-neutral-400">
          {attempts > 0 ? t('ui.puzzle.attempts', { count: attempts }) : ''}
        </span>
        <button
          type="button"
          data-testid="puzzle-submit"
          disabled={!canSubmit}
          onClick={onSubmit}
          className={buttonClass}
        >
          {t('ui.puzzle.submit')}
        </button>
      </div>
    </Panel>
  )
}

function CodePuzzle({ puzzle }: { puzzle: CodePuzzleDef }) {
  const t = useT()
  const [entry, setEntry] = useState('')
  const [failed, setFailed] = useState(false)

  const press = useCallback(
    (digit: string) => {
      audio.play('blip')
      setFailed(false)
      setEntry((current) => (current.length < puzzle.length ? current + digit : current))
    },
    [puzzle.length],
  )

  const erase = useCallback(() => {
    setFailed(false)
    setEntry((current) => current.slice(0, -1))
  }, [])

  const submit = useCallback(() => {
    if (!isAnswerComplete(puzzle, entry)) return
    if (submitAnswer(puzzle, entry)) return
    setFailed(true)
    setEntry('')
  }, [entry, puzzle])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const digit = digitFromCode(event.code)
      if (digit) press(digit)
      else if (event.code === 'Backspace') erase()
      else if (event.code === 'Enter' || event.code === 'NumpadEnter') submit()
      else return
      // กัน Browser ทำงานเริ่มต้นของปุ่ม เช่น Backspace = ย้อนหน้าเว็บ ซึ่งจะพาออกจากเกม
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [erase, press, submit])

  return (
    <PuzzleFrame
      puzzle={puzzle}
      failed={failed}
      canSubmit={isAnswerComplete(puzzle, entry)}
      onSubmit={submit}
    >
      <div
        data-testid="puzzle-entry"
        aria-live="polite"
        className="mb-3 flex justify-center gap-2 font-mono text-3xl"
      >
        {Array.from({ length: puzzle.length }, (_, index) => (
          <span
            key={index}
            className="grid h-12 w-10 place-items-center rounded border border-neutral-500 bg-black"
          >
            {entry[index] ?? ''}
          </span>
        ))}
      </div>

      <div className="mx-auto grid w-[min(100%,260px)] grid-cols-3 gap-2">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            data-testid={`puzzle-key-${digit}`}
            onClick={() => press(digit)}
            className={`${buttonClass} py-3 text-lg ${digit === '0' ? 'col-start-2' : ''}`}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          data-testid="puzzle-delete"
          onClick={erase}
          className={`${buttonClass} py-3`}
        >
          {t('ui.puzzle.delete')}
        </button>
      </div>
    </PuzzleFrame>
  )
}

function SequencePuzzle({ puzzle }: { puzzle: SequencePuzzleDef }) {
  const t = useT()
  const [order, setOrder] = useState(() => puzzle.items.map((item) => item.id))
  const [failed, setFailed] = useState(false)

  const move = (index: number, delta: -1 | 1) => {
    audio.play('blip')
    setFailed(false)
    setOrder((current) => moveSequenceItem(current, index, delta))
  }

  const submit = () => {
    if (!submitAnswer(puzzle, order)) setFailed(true)
  }

  return (
    <PuzzleFrame puzzle={puzzle} failed={failed} canSubmit onSubmit={submit}>
      <ol className="mx-auto flex w-[min(100%,340px)] flex-col gap-2">
        {order.map((id, index) => {
          const item = puzzle.items.find((entry) => entry.id === id)
          return (
            <li
              key={id}
              data-testid="puzzle-sequence-item"
              data-item={id}
              className="flex items-center gap-2 rounded border border-neutral-500 bg-black px-3 py-2"
            >
              <span className="w-5 text-sm text-neutral-500">{index + 1}</span>
              <span className="flex-1 text-xl">{item ? t(item.label) : id}</span>
              <button
                type="button"
                data-testid="puzzle-sequence-up"
                aria-label={t('ui.puzzle.move_up')}
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className={buttonClass}
              >
                ▲
              </button>
              <button
                type="button"
                data-testid="puzzle-sequence-down"
                aria-label={t('ui.puzzle.move_down')}
                disabled={index === order.length - 1}
                onClick={() => move(index, 1)}
                className={buttonClass}
              >
                ▼
              </button>
            </li>
          )
        })}
      </ol>
    </PuzzleFrame>
  )
}

export function PuzzlePanel({ puzzleId }: { puzzleId: string }) {
  const puzzle = getPuzzle(puzzleId)
  if (!puzzle) return null

  switch (puzzle.type) {
    case 'code':
      return <CodePuzzle puzzle={puzzle} />
    case 'sequence':
      return <SequencePuzzle puzzle={puzzle} />
  }
}
