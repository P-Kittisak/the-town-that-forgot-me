import { useEffect, useMemo, useState } from 'react'
import { audio } from '../../engine/audio/audioEngine'
import { useDialogueStore } from '../../engine/story/dialogueStore'
import { useT } from '../../hooks/useT'

const TYPE_INTERVAL_MS = 22

type TypedTextProps = {
  text: string
  revealed: boolean
  onDone: () => void
}

// แสดงข้อความทีละตัวอักษร ; revealed = true ให้แสดงครบทันที
function TypedText({ text, revealed, onDone }: TypedTextProps) {
  const characters = useMemo(() => Array.from(text), [text])
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (revealed) return
    const timer = window.setInterval(() => setCount((value) => value + 1), TYPE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [revealed])

  useEffect(() => {
    if (!revealed && count >= characters.length) onDone()
  }, [count, characters.length, revealed, onDone])

  return <>{revealed ? text : characters.slice(0, count).join('')}</>
}

export function DialogueBox() {
  const t = useT()
  const conversationId = useDialogueStore((state) => state.conversationId)
  const nodeId = useDialogueStore((state) => state.nodeId)
  const node = useDialogueStore((state) => state.node)
  const revealed = useDialogueStore((state) => state.revealed)
  const choices = useDialogueStore((state) => state.choices)
  const selectedChoice = useDialogueStore((state) => state.selectedChoice)
  const confirm = useDialogueStore((state) => state.confirm)
  const choose = useDialogueStore((state) => state.choose)
  const markRevealed = useDialogueStore((state) => state.markRevealed)

  // เสียงสั้นๆ ทุกครั้งที่ขึ้นบรรทัดใหม่
  useEffect(() => {
    if (nodeId) audio.play('blip')
  }, [conversationId, nodeId])

  if (!node) return null

  const showChoices = revealed && choices.length > 0

  return (
    <div
      data-testid="dialogue-box"
      data-revealed={revealed}
      onClick={showChoices ? undefined : confirm}
      className="pointer-events-auto mx-auto mb-3 w-[min(94vw,720px)] cursor-pointer rounded border-2 border-neutral-300/80 bg-black/85 px-4 py-3 text-neutral-100 select-none"
    >
      {node.speaker && (
        <div data-testid="dialogue-speaker" className="mb-1 text-sm font-bold text-red-400">
          {t(node.speaker)}
        </div>
      )}

      <p
        data-testid="dialogue-text"
        className="min-h-[3.2em] text-base leading-relaxed whitespace-pre-wrap sm:text-lg"
      >
        {/* key ทำให้เริ่มพิมพ์ใหม่ทุกครั้งที่เปลี่ยนบรรทัด */}
        <TypedText
          key={`${conversationId}:${nodeId}`}
          text={t(node.text)}
          revealed={revealed}
          onDone={markRevealed}
        />
      </p>

      {showChoices ? (
        <ul className="mt-2 flex flex-col gap-1">
          {choices.map((choice, index) => (
            <li key={choice.text}>
              <button
                type="button"
                data-testid="dialogue-choice"
                data-selected={index === selectedChoice}
                onClick={() => choose(index)}
                className={`w-full rounded border px-3 py-2 text-left text-base ${
                  index === selectedChoice
                    ? 'border-red-400 bg-red-950/70'
                    : 'border-neutral-600 bg-neutral-900/70'
                }`}
              >
                {choice.text ? t(choice.text) : ''}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div
          aria-label={t('ui.dialogue.next')}
          className={`text-right text-xs ${revealed ? 'animate-pulse opacity-80' : 'opacity-0'}`}
        >
          ▼
        </div>
      )}
    </div>
  )
}
