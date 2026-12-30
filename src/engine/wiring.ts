import { audio } from './audio/audioEngine'
import { soundForEvent } from './audio/sounds'
import { getEnding, getItem, getMemory, getQuest } from './content/contentRegistry'
import { useMetaStore } from './meta/metaStore'
import { requestAutosave } from './save/autosave'
import { onGameEvent } from './state/gameEvents'
import { useGameStore } from './state/gameStore'
import { getWorld } from './state/worldBridge'
import { useDialogueStore } from './story/dialogueStore'
import { useUiStore } from './ui/uiStore'

let connected = false

// ต่อเหตุการณ์ของเกมเข้ากับ UI (ข้อความแจ้งเตือน, หน้าต่างปริศนา, บทสนทนา, ฉาก Chapter) เสียง และ Autosave
// เรียกครั้งเดียวตอนเริ่มโปรแกรม
export function connectEngine(): void {
  if (connected) return
  connected = true

  onGameEvent((event) => {
    const ui = useUiStore.getState()

    const sound = soundForEvent(event)
    if (sound) audio.play(sound)

    switch (event.type) {
      case 'item-added': {
        const item = getItem(event.itemId)
        if (item) ui.pushToast('toast.item_added', { item: item.name })
        break
      }
      case 'quest-started': {
        const quest = getQuest(event.questId)
        if (quest) ui.pushToast('toast.quest_started', { quest: quest.title })
        break
      }
      case 'objective-completed': {
        const objective = getQuest(event.questId)?.objectives.find(
          (entry) => entry.id === event.objectiveId,
        )
        if (objective) ui.pushToast('toast.objective_completed', { objective: objective.text })
        requestAutosave()
        break
      }
      case 'quest-completed': {
        const quest = getQuest(event.questId)
        if (quest) ui.pushToast('toast.quest_completed', { quest: quest.title })
        requestAutosave()
        break
      }
      case 'puzzle-solved':
        requestAutosave()
        break
      case 'open-puzzle':
        ui.openPuzzle(event.puzzleId)
        break
      case 'start-dialogue':
        useDialogueStore.getState().start(event.conversationId)
        break
      case 'show-card':
        ui.showCard(event.cardId)
        break
      case 'travel':
        getWorld()?.travel(event.position)
        break
      case 'enter-memory': {
        // จำตำแหน่งปัจจุบันไว้ก่อน แล้วย้ายเข้าแผนที่ของความทรงจำ
        const memory = getMemory(event.memoryId)
        if (!memory) break
        const world = getWorld()
        const game = useGameStore.getState()
        game.setMemoryReturn(world ? world.getPosition() : game.location)
        world?.travel({ mapId: memory.mapId, spawnId: memory.spawnId })
        break
      }
      case 'leave-memory': {
        const game = useGameStore.getState()
        const back = event.to ?? game.memoryReturn
        if (!back) break
        game.setMemoryReturn(null)
        getWorld()?.travel(back)
        break
      }
      case 'ending-reached': {
        // จดฉากจบที่พบไว้ข้ามรอบการเล่น แล้วแสดงฉากจบ
        const ending = getEnding(event.endingId)
        if (!ending) break
        useMetaStore.getState().recordEnding(ending.id)
        ui.showCard(ending.card)
        break
      }
      case 'game-saved':
        // บันทึกอัตโนมัติเกิดบ่อย จึงแสดงเป็นเครื่องหมายเล็กๆ ; บันทึกเองแสดงเป็นข้อความ
        if (event.auto) ui.markAutosaved()
        else ui.pushToast('toast.saved')
        break
      case 'game-loaded':
        useDialogueStore.getState().end()
        useDialogueStore.getState().clearHistory()
        ui.reset()
        ui.pushToast('toast.loaded')
        break
    }
  })
}
