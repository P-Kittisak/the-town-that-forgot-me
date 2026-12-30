import { useState } from 'react'
import { getItem } from '../../engine/content/contentRegistry'
import { ITEM_CATEGORIES, type ItemCategory, type ItemDef } from '../../engine/content/types'
import { useGameStore } from '../../engine/state/gameStore'
import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { Panel } from '../common/Panel'
import { selectableClass } from '../common/styles'

export function InventoryPanel() {
  const t = useT()
  const closePanel = useUiStore((state) => state.closePanel)
  const ownedIds = useGameStore((state) => state.items)
  const [category, setCategory] = useState<ItemCategory>('evidence')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const owned = ownedIds
    .map((id) => getItem(id))
    .filter((item): item is ItemDef => item !== undefined)
  const inCategory = owned.filter((item) => item.category === category)
  const selected = inCategory.find((item) => item.id === selectedId)

  return (
    <Panel title={t('ui.inventory.title')} testId="inventory-panel" onClose={closePanel}>
      <div role="tablist" className="mb-3 flex flex-wrap gap-2">
        {ITEM_CATEGORIES.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={entry === category}
            data-testid={`inventory-tab-${entry}`}
            onClick={() => setCategory(entry)}
            className={`rounded border px-3 py-1 text-sm ${
              entry === category
                ? 'border-red-400 bg-red-950/70'
                : 'border-neutral-600 bg-neutral-900 hover:bg-neutral-800'
            }`}
          >
            {t(`ui.inventory.category.${entry}`)} (
            {owned.filter((item) => item.category === entry).length})
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ul className="flex flex-col gap-1">
          {inCategory.length === 0 && (
            <li className="text-sm text-neutral-400">{t('ui.inventory.empty')}</li>
          )}
          {inCategory.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid="inventory-item"
                data-item={item.id}
                onClick={() => setSelectedId(item.id)}
                className={selectableClass(item.id === selectedId)}
              >
                {t(item.name)}
              </button>
            </li>
          ))}
        </ul>

        <div
          data-testid="inventory-detail"
          className="min-h-32 rounded border border-neutral-700 bg-black/40 p-3 text-sm leading-relaxed whitespace-pre-wrap"
        >
          {selected ? (
            <>
              <h3 className="mb-2 text-base font-bold text-red-300">{t(selected.name)}</h3>
              {t(selected.description)}
            </>
          ) : (
            <span className="text-neutral-400">{t('ui.inventory.select')}</span>
          )}
        </div>
      </div>
    </Panel>
  )
}
