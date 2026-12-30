import { expect, test, type Page } from '@playwright/test'
import {
  closePanel,
  dismissCard,
  en,
  enterCode,
  expectLine,
  expectNoDialogue,
  getState,
  leavePlatform,
  openGame,
  openPanel,
  openTitle,
  readLines,
  th,
  waitForAutosave,
  waitForMap,
  walkToBench,
  walkToLocker,
  walkToTelephone,
  walkToTimetable,
} from './helpers'

// ระบบของ Phase 2 : Inventory, ภารกิจ, ปริศนา, กระดานสืบสวน, Story Flag, Save / Load

const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const objective = (page: Page, id: string) =>
  page.locator(`[data-testid="journal-objective"][data-objective="${id}"]`)
const inventoryItem = (page: Page, id: string) =>
  page.locator(`[data-testid="inventory-item"][data-item="${id}"]`)

// อ่านจดหมายที่ม้านั่งจนได้จดหมายเข้ากระเป๋า
async function readLetterAtBench(page: Page) {
  await walkToBench(page)
  await page.keyboard.press('e')
  await readLines(page, [
    'dialogue.prologue.bench.n1',
    'dialogue.prologue.bench.n2',
    'dialogue.prologue.bench.n3',
    'dialogue.prologue.bench.n4',
    'dialogue.prologue.bench.n5',
  ])
  await expectNoDialogue(page)
}

test('เริ่มเกมใหม่ได้ไอเทมตั้งต้นและภารกิจแรก แสดงบน HUD', async ({ page }) => {
  await openTitle(page)
  await page.getByTestId('title-new-game').click()

  // ข้อความแจ้งเตือนรอจนฉากเปิด Prologue ถูกปิดจึงแสดง และอยู่ไม่กี่วินาที จึงตรวจก่อนรอแผนที่โหลด
  await expect(page.getByTestId('toast')).toHaveCount(0)
  await dismissCard(page, 'prologue_title')
  await expect(toast(page, th['item.train_ticket.name'])).toBeVisible()
  await expect(toast(page, th['quest.prologue_arrival.title'])).toBeVisible()
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.prologue_arrival.title'])
  await expect(page.getByTestId('quest-tracker-objective')).toHaveText(
    th['quest.prologue_arrival.read_letter'],
  )
  await waitForMap(page, 'station_platform')
})

test('เปิดปิดหน้าต่างด้วยปุ่มลัด และเดินไม่ได้ระหว่างเปิดหน้าต่าง', async ({ page }) => {
  await openGame(page)

  await page.keyboard.press('i')
  await expect(page.getByTestId('inventory-panel')).toBeVisible()

  const before = await getState(page)
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(300)
  await page.keyboard.up('ArrowRight')
  expect((await getState(page)).x).toBe(before.x)

  // ปุ่มลัดของหน้าต่างอื่นสลับหน้าต่าง ; ปุ่มลัดเดิมหรือ Esc ปิด
  await page.keyboard.press('j')
  await expect(page.getByTestId('journal-panel')).toBeVisible()
  await expect(page.getByTestId('inventory-panel')).toHaveCount(0)
  await page.keyboard.press('b')
  await expect(page.getByTestId('board-panel')).toBeVisible()
  await page.keyboard.press('b')
  await expect(page.getByTestId('board-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('menu-panel')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('menu-panel')).toHaveCount(0)

  await page.keyboard.down('ArrowRight')
  await page.waitForFunction((x) => (window.__ttfm?.getState().x ?? 0) > x + 5, before.x)
  await page.keyboard.up('ArrowRight')
})

test('เล่น Prologue ครบ : จดหมาย, ปริศนาตู้ล็อกเกอร์, กระดานสืบสวน, โทรศัพท์ จนภารกิจสำเร็จ', async ({
  page,
}) => {
  test.slow()
  const errors = await openGame(page)

  // ตู้ล็อกเกอร์ก่อนอ่านจดหมาย : ยังไม่รู้ว่าต้องเปิด จึงไม่เปิดหน้าปริศนา
  await walkToLocker(page)
  await page.keyboard.press('e')
  await readLines(page, ['dialogue.prologue.locker.locked1', 'dialogue.prologue.locker.locked2'])
  await expectNoDialogue(page)
  await expect(page.getByTestId('puzzle-panel')).toHaveCount(0)

  // อ่านจดหมาย -> ได้หลักฐาน เป้าหมายแรกสำเร็จ และเป้าหมายตู้ล็อกเกอร์ปรากฏ
  await readLetterAtBench(page)
  await expect(toast(page, th['item.letter_yui.name'])).toBeVisible()
  await expect(page.getByTestId('quest-tracker-objective')).toHaveText(
    th['quest.prologue_arrival.open_locker'],
  )

  await openPanel(page, 'inventory')
  await expect(page.getByTestId('inventory-tab-evidence')).toContainText('(1)')
  await inventoryItem(page, 'letter_yui').click()
  await expect(page.getByTestId('inventory-detail')).toContainText('รหัสคือเวลาที่รถไฟเที่ยวสุดท้ายมาถึง')
  await page.getByTestId('inventory-tab-key').click()
  await expect(inventoryItem(page, 'train_ticket')).toBeVisible()
  await expect(inventoryItem(page, 'letter_yui')).toHaveCount(0)
  await closePanel(page)

  // ตารางเดินรถ -> ได้เอกสารที่เป็นเบาะแสของรหัส
  await walkToTimetable(page)
  await page.keyboard.press('e')
  await readLines(page, ['dialogue.prologue.timetable.n1', 'dialogue.prologue.timetable.n2'])
  await expectNoDialogue(page)

  // ตู้ล็อกเกอร์ : รหัสผิด -> แจ้งและนับครั้ง ; รหัสถูก -> ได้รูปถ่าย
  await walkToLocker(page)
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.locker.try'])
  await page.keyboard.press('e')
  await expect(page.getByTestId('puzzle-panel')).toBeVisible()
  await expect(page.getByTestId('puzzle-clues')).toContainText(th['item.letter_yui.name'])
  await expect(page.getByTestId('puzzle-clues')).toContainText(th['item.timetable_note.name'])

  await expect(page.getByTestId('puzzle-submit')).toBeDisabled()
  await enterCode(page, '0000')
  await expect(page.getByTestId('puzzle-feedback')).toHaveText(th['puzzle.station_locker.fail'])
  await expect(page.getByTestId('puzzle-attempts')).toContainText('1')
  await expect(page.getByTestId('puzzle-panel')).toBeVisible()

  // พิมพ์รหัสด้วยคีย์บอร์ด รวมการลบ
  await page.keyboard.type('2359')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('2')
  await expect(page.getByTestId('puzzle-entry')).toHaveText('2352')
  await page.keyboard.press('Enter')

  await expect(page.getByTestId('puzzle-panel')).toHaveCount(0)
  await expect(toast(page, th['item.torn_photo.name'])).toBeVisible()
  await readLines(page, [
    'dialogue.prologue.locker_opened.n1',
    'dialogue.prologue.locker_opened.n2',
    'dialogue.prologue.locker_opened.n3',
  ])
  await expectNoDialogue(page)

  // ตู้ล็อกเกอร์หลังไขแล้ว
  await page.waitForTimeout(200)
  await page.keyboard.press('e')
  await readLines(page, ['dialogue.prologue.locker.empty'])
  await expectNoDialogue(page)

  // กระดานสืบสวน : หลักฐานชิ้นเดียว = เป็นไปได้ ; ครบสองชิ้น = มีหลักฐานสนับสนุน
  await openPanel(page, 'board')
  const hypothesis = (id: string) =>
    page.locator(`[data-testid="board-hypothesis"][data-hypothesis="${id}"]`)
  const evidence = (id: string) => page.locator(`[data-testid="board-evidence"][data-item="${id}"]`)

  await expect(page.getByTestId('board-hypothesis')).toHaveCount(2)
  await expect(page.getByTestId('board-evaluate')).toBeDisabled()
  await hypothesis('been_here').click()
  await evidence('letter_yui').click()
  await page.getByTestId('board-evaluate').click()
  await expect(page.getByTestId('board-result')).toHaveAttribute('data-verdict', 'plausible')
  await expect(page.getByTestId('board-result')).toContainText(th['hypothesis.been_here.plausible'])

  await evidence('torn_photo').click()
  await page.getByTestId('board-evaluate').click()
  await expect(page.getByTestId('board-result')).toHaveAttribute('data-verdict', 'supported')
  await expect(hypothesis('been_here')).toContainText(th['ui.board.verdict.supported'])
  await closePanel(page)

  // ออกหน้าสถานี -> เป้าหมายสำเร็จ และเป้าหมายโทรศัพท์ปรากฏ
  await leavePlatform(page)
  await expect(page.getByTestId('quest-tracker-objective')).toHaveText(
    th['quest.prologue_arrival.check_phone'],
  )

  await walkToTelephone(page)
  await page.keyboard.press('e')
  await readLines(page, ['dialogue.prologue.telephone.n1', 'dialogue.prologue.telephone.n2'])
  await expectLine(page, th['dialogue.prologue.telephone.n3'], th['character.ren'])
  await page.keyboard.press('e')
  await expect(toast(page, th['toast.quest_completed'].replace('{quest}', ''))).toBeVisible()
  await readLines(page, [
    'dialogue.prologue.telephone.answer1',
    'dialogue.prologue.telephone.answer2',
    'dialogue.prologue.telephone.answer3',
  ])
  await expectNoDialogue(page)

  // ภารกิจสำเร็จ : HUD ไม่แสดงภารกิจแล้ว และบันทึกภารกิจย้ายไปหมวดสำเร็จ
  await expect(page.getByTestId('quest-tracker')).toHaveCount(0)
  await openPanel(page, 'journal')
  await expect(page.getByTestId('journal-quest')).toHaveAttribute('data-completed', 'true')
  for (const id of ['read_letter', 'open_locker', 'leave_station', 'check_phone']) {
    await expect(objective(page, id)).toHaveAttribute('data-done', 'true')
  }
  await closePanel(page)

  // สมมติฐานเรื่องโทรศัพท์ปลดล็อกหลังตรวจสอบโทรศัพท์ และหลักฐานที่ขัดแย้งถูกตรวจพบ
  await openPanel(page, 'board')
  await expect(page.getByTestId('board-hypothesis')).toHaveCount(4)
  await hypothesis('caller_wrong').click()
  await evidence('phone_call_voice').click()
  await page.getByTestId('board-evaluate').click()
  await expect(page.getByTestId('board-result')).toHaveAttribute('data-verdict', 'contradicted')
  await expect(page.getByTestId('board-result')).toContainText(
    th['hypothesis.caller_wrong.contradicted'],
  )
  await hypothesis('caller_yui').click()
  await evidence('letter_yui').click()
  await page.getByTestId('board-evaluate').click()
  await expect(page.getByTestId('board-result')).toHaveAttribute('data-verdict', 'plausible')

  expect(errors).toEqual([])
})

test('บันทึกเกมลงช่อง แล้วโหลดกลับมาได้สถานะและตำแหน่งเดิม', async ({ page }) => {
  const errors = await openGame(page)
  await readLetterAtBench(page)

  await openPanel(page, 'menu')
  const slot1 = page.locator('[data-testid="save-slot"][data-slot="slot1"]')
  await expect(slot1).toHaveAttribute('data-filled', 'false')
  await slot1.getByTestId('save-slot-save').click()
  await expect(slot1).toHaveAttribute('data-filled', 'true')
  await expect(slot1).toContainText(th['map.station_platform'])
  await closePanel(page)
  const saved = await getState(page)

  // เล่นต่อ : เดินไปได้เอกสารเพิ่ม แล้วโหลดช่องที่บันทึกไว้
  await walkToTimetable(page)
  await page.keyboard.press('e')
  await readLines(page, ['dialogue.prologue.timetable.n1', 'dialogue.prologue.timetable.n2'])
  await expectNoDialogue(page)

  await openPanel(page, 'menu')
  await slot1.getByTestId('save-slot-load').click()
  await expect(page.getByTestId('menu-panel')).toHaveCount(0)
  await expect(toast(page, th['toast.loaded'])).toBeVisible()
  await page.waitForFunction(({ x, y }) => {
    const state = window.__ttfm?.getState()
    return state !== undefined && Math.abs(state.x - x) < 1 && Math.abs(state.y - y) < 1
  }, saved)
  expect((await getState(page)).facing).toBe(saved.facing)

  await openPanel(page, 'inventory')
  await expect(inventoryItem(page, 'letter_yui')).toBeVisible()
  await page.getByTestId('inventory-tab-document').click()
  await expect(inventoryItem(page, 'timetable_note')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('ปิดเกมแล้วเปิดใหม่ เล่นต่อจาก Autosave ได้', async ({ page }) => {
  await openTitle(page)
  // ยังไม่เคยเล่น : ไม่มีปุ่มเล่นต่อ
  await expect(page.getByTestId('title-continue')).toHaveCount(0)

  await page.getByTestId('title-new-game').click()
  await dismissCard(page, 'prologue_title')
  await waitForMap(page, 'station_platform')
  await readLetterAtBench(page)
  // ครั้งแรกตอนเข้าแผนที่ ครั้งที่สองตอนเป้าหมายอ่านจดหมายสำเร็จ
  await waitForAutosave(page, 2)
  const before = await getState(page)

  await page.reload()
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await page.getByTestId('title-continue').click()
  await waitForMap(page, 'station_platform')

  const after = await getState(page)
  expect(after.x).toBeCloseTo(before.x, 0)
  expect(after.y).toBeCloseTo(before.y, 0)
  await expect(page.getByTestId('quest-tracker-objective')).toHaveText(
    th['quest.prologue_arrival.open_locker'],
  )
  await openPanel(page, 'inventory')
  await expect(inventoryItem(page, 'letter_yui')).toBeVisible()
  await closePanel(page)

  // โหลดจากรายการช่องบนหน้าเมนูหลักได้เช่นกัน
  await page.reload()
  await page.getByTestId('title-load').click()
  const autoSlot = page.locator('[data-testid="save-slot"][data-slot="auto"]')
  await expect(autoSlot).toHaveAttribute('data-filled', 'true')
  await expect(page.getByTestId('save-slot-save')).toHaveCount(0)
  await autoSlot.getByTestId('save-slot-load').click()
  await waitForMap(page, 'station_platform')
})

test('เปลี่ยนภาษาจากเมนู มีผลทันทีและจำไว้หลังเปิดเกมใหม่', async ({ page }) => {
  await openGame(page)
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.prologue_arrival.title'])

  await openPanel(page, 'menu')
  await page.getByTestId('language-toggle').click()
  await expect(page.getByTestId('menu-panel')).toContainText(en['ui.menu.title'])
  await closePanel(page)
  await expect(page.getByTestId('quest-tracker')).toContainText(en['quest.prologue_arrival.title'])
  await expect(page.getByTestId('hud-inventory')).toHaveText(en['ui.hud.inventory'])

  await page.reload()
  await expect(page.getByTestId('title-new-game')).toHaveText(en['ui.title.new_game'])
})
