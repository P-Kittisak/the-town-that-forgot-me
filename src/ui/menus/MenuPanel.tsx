import { useUiStore } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'
import { Panel } from '../common/Panel'
import { buttonClass } from '../common/styles'
import { SaveSlotList } from './SaveSlotList'
import { SettingsControls } from './SettingsControls'

// เมนูระหว่างเล่น : การตั้งค่า, บันทึก / โหลดเกม และกลับหน้าเมนูหลัก
export function MenuPanel() {
  const t = useT()
  const closePanel = useUiStore((state) => state.closePanel)
  const requestTitle = useUiStore((state) => state.requestTitle)

  return (
    <Panel title={t('ui.menu.title')} testId="menu-panel" onClose={closePanel}>
      <div className="mb-4">
        <SettingsControls />
      </div>

      <h3 className="mb-2 text-sm font-bold text-neutral-400">
        {t('ui.menu.save')} / {t('ui.menu.load')}
      </h3>
      <SaveSlotList canSave />

      <div className="mt-4 flex justify-end">
        <button type="button" data-testid="menu-title" onClick={requestTitle} className={buttonClass}>
          {t('ui.card.back_to_title')}
        </button>
      </div>
    </Panel>
  )
}
