import { useState } from 'react'
import { getContent } from '../../engine/content/contentRegistry'
import { useGameStore } from '../../engine/state/gameStore'
import { useDialogueStore } from '../../engine/story/dialogueStore'
import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { Panel } from '../common/Panel'
import { buildQuestViews, type QuestView } from './questView'

type Tab = 'quests' | 'history'
const TABS: Tab[] = ['quests', 'history']

function QuestCard({ quest }: { quest: QuestView }) {
  const t = useT()
  return (
    <article
      data-testid="journal-quest"
      data-quest={quest.id}
      data-completed={quest.completed}
      className="rounded border border-neutral-700 bg-black/40 p-3"
    >
      <h4 className="font-bold text-red-300">{t(quest.title)}</h4>
      <p className="mb-2 text-sm text-neutral-300">{t(quest.description)}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {quest.objectives.map((objective) => (
          <li
            key={objective.id}
            data-testid="journal-objective"
            data-objective={objective.id}
            data-done={objective.done}
            className={objective.done ? 'text-neutral-500 line-through' : ''}
          >
            {objective.done ? '☑' : '☐'} {t(objective.text)}
          </li>
        ))}
      </ul>
    </article>
  )
}

function QuestList() {
  const t = useT()
  const state = useGameStore()
  const quests = buildQuestViews(getContent().quests, state)
  const active = quests.filter((quest) => !quest.completed)
  const completed = quests.filter((quest) => quest.completed)

  return (
    <>
      {quests.length === 0 && <p className="text-sm text-neutral-400">{t('ui.journal.empty')}</p>}

      {active.length > 0 && (
        <section className="mb-4 flex flex-col gap-2">
          <h3 className="text-sm font-bold text-neutral-400">{t('ui.journal.active')}</h3>
          {active.map((quest) => (
            <QuestCard key={quest.id} quest={quest} />
          ))}
        </section>
      )}

      {completed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-neutral-400">{t('ui.journal.completed')}</h3>
          {completed.map((quest) => (
            <QuestCard key={quest.id} quest={quest} />
          ))}
        </section>
      )}
    </>
  )
}

// บทสนทนาที่อ่านไปแล้วในรอบการเล่นนี้ เรียงจากล่าสุดขึ้นก่อน
function DialogueHistory() {
  const t = useT()
  const history = useDialogueStore((state) => state.history)

  if (history.length === 0) {
    return <p className="text-sm text-neutral-400">{t('ui.journal.history_empty')}</p>
  }

  return (
    <ol className="flex flex-col gap-2 text-sm">
      {[...history].reverse().map((entry, index) => (
        <li key={history.length - index} data-testid="history-entry" className="leading-relaxed">
          {entry.speaker && <span className="mr-2 font-bold text-red-300">{t(entry.speaker)}</span>}
          <span className="whitespace-pre-wrap">{t(entry.text)}</span>
          {entry.choice && (
            <span data-testid="history-choice" className="block pl-3 text-neutral-400">
              ▸ {t(entry.choice)}
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

export function JournalPanel() {
  const t = useT()
  const closePanel = useUiStore((state) => state.closePanel)
  const [tab, setTab] = useState<Tab>('quests')

  return (
    <Panel title={t('ui.journal.title')} testId="journal-panel" onClose={closePanel}>
      <div role="tablist" className="mb-3 flex gap-2">
        {TABS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={entry === tab}
            data-testid={`journal-tab-${entry}`}
            onClick={() => setTab(entry)}
            className={`rounded border px-3 py-1 text-sm ${
              entry === tab
                ? 'border-red-400 bg-red-950/70'
                : 'border-neutral-600 bg-neutral-900 hover:bg-neutral-800'
            }`}
          >
            {t(`ui.journal.tab.${entry}`)}
          </button>
        ))}
      </div>

      {tab === 'quests' ? <QuestList /> : <DialogueHistory />}
    </Panel>
  )
}
