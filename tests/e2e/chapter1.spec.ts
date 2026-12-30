import { expect, test, type Page } from '@playwright/test'
import {
  cemeteryGateToGrave,
  closePanel,
  dismissCard,
  expectLine,
  expectNoDialogue,
  getAudio,
  getState,
  holdKeyUntilDialogue,
  houseDoorToNameplate,
  keyboardMover,
  moveTo,
  nameplateToNeighbor,
  openGame,
  openPanel,
  priestToCalendarSign,
  readLines,
  registerBoxToCemeteryGate,
  residentialToHouseDoor,
  residentialToStreet,
  shopWindowToShopkeeper,
  startChapter1,
  streetToResidential,
  streetToShopWindow,
  streetToTemple,
  templeToPriest,
  templeToRegisterBox,
  th,
  waitForMap,
  walkToMap,
} from './helpers'

// ระบบและเนื้อหาของ Phase 3 : ฉากจบ Prologue, เมือง, ตัวละคร, ปริศนาเรียงลำดับ, เสียง, ฉากจบ Chapter 1

const lines = (prefix: string, ids: string[]) => ids.map((id) => `dialogue.${prefix}.${id}`)

// กดตรวจสอบสิ่งที่อยู่ตรงหน้า แล้วอ่านบทสนทนาตาม Key จนจบ
async function inspect(page: Page, prefix: string, ids: string[]) {
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines(prefix, ids))
  await expectNoDialogue(page)
}

const objective = (page: Page) => page.getByTestId('quest-tracker-objective')
const sequenceItem = (page: Page, id: string) =>
  page.locator(`[data-testid="puzzle-sequence-item"][data-item="${id}"]`)

test('จบ Prologue : ออกจากสถานีไม่ได้จนกว่าภารกิจจะจบ แล้วเข้าเมืองพร้อมฉากเปิด Chapter 1', async ({
  page,
}) => {
  test.slow()
  const errors = await openGame(page)
  const mover = keyboardMover(page)

  // ออกไปหน้าสถานี แล้วคุยกับนายสถานี (ตัวละครขวางทางเดินและหันมาหาผู้เล่น)
  await moveTo(page, mover, 'y', 200, 8)
  await walkToMap(page, 'down', 'station_front')
  await moveTo(page, mover, 'y', 120, 3)
  // กดเดินเข้าหานายสถานีค้างไว้นานกว่าที่ต้องใช้ : ชนตัวเขาแล้วเดินทะลุไม่ได้
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => (window.__ttfm?.getState().x ?? 0) >= 317)
  await page.waitForTimeout(500)
  await page.keyboard.up('ArrowRight')
  expect((await getState(page)).x).toBeLessThan(320)
  await inspect(page, 'prologue.station_master', ['n1', 'n2', 'n3'])

  // เดินไปทางออกเข้าเมืองทั้งที่ภารกิจยังไม่จบ : เร็นไม่ไป และยังอยู่แผนที่เดิม
  await moveTo(page, mover, 'y', 168, 4)
  await holdKeyUntilDialogue(page, 'ArrowRight')
  await readLines(page, ['dialogue.prologue.leave.not_yet'])
  await expectNoDialogue(page)
  expect((await getState(page)).mapId).toBe('station_front')

  // ยืนอยู่ในพื้นที่ทางออกต่อ บทสนทนาต้องไม่เริ่มซ้ำเอง
  await page.waitForTimeout(500)
  await expectNoDialogue(page)

  // ทำภารกิจ Prologue ให้จบ (ใช้ช่องทางสำหรับ Test) แล้วเดินออกจากพื้นที่ทางออกและกลับเข้าไปใหม่
  await page.evaluate(() =>
    window.__ttfm?.applyEffects([{ giveItem: 'letter_yui' }, { setFlag: 'phone_checked' }]),
  )
  await page.evaluate(() => window.__ttfm?.applyEffects([{ setFlag: 'visited.station_front' }]))
  await expect(objective(page)).toHaveText(th['quest.prologue_arrival.open_locker'])
  await page.evaluate(() => window.__ttfm?.applyEffects([{ startDialogue: 'station_locker' }]))
  await expectLine(page, th['dialogue.prologue.locker.try'])
  await page.keyboard.press('e')
  for (const digit of '2352') await page.getByTestId(`puzzle-key-${digit}`).click()
  await page.getByTestId('puzzle-submit').click()
  await readLines(page, lines('prologue.locker_opened', ['n1', 'n2', 'n3']))
  await expectNoDialogue(page)
  await expect(page.getByTestId('quest-tracker')).toHaveCount(0)

  await mover('left', { axis: 'x', op: '<=', value: 500 })
  await holdKeyUntilDialogue(page, 'ArrowRight')
  await readLines(page, lines('prologue.leave', ['end1', 'end2', 'end3', 'end4', 'end5']))

  // ฉากเปิด Chapter 1 แสดงทับจอ ระหว่างนั้นเกมย้ายไปถนนร้านค้า
  await dismissCard(page, 'ch1_title')
  await waitForMap(page, 'town_street')
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.ch1_empty_town.title'])
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.find_home'])

  const audio = await getAudio(page)
  expect(audio.log).toContain('sfx:train')
  expect(audio.log).toContain('sfx:card')
  expect(audio.ambience).toBe('town')

  // กลับไปสถานีได้ตามปกติหลัง Chapter 1 เริ่ม
  await walkToMap(page, 'left', 'station_front')
  expect(errors).toEqual([])
})

test('เล่น Chapter 1 ครบ : บ้าน, เพื่อนบ้าน, ร้านถ่ายรูป, ปริศนาที่วัด, หลุมศพ จนถึงฉากจบและกลับเมนูหลัก', async ({
  page,
}) => {
  test.setTimeout(240_000)
  const errors = await startChapter1(page)
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.find_home'])

  // --- ย่านบ้านพัก ---
  await streetToResidential(page)
  await residentialToHouseDoor(page)
  await inspect(page, 'ch1.house_door', ['n1', 'n2', 'n3'])
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.ask_neighbor'])

  await houseDoorToNameplate(page)
  await inspect(page, 'ch1.nameplate', ['n1', 'n2'])

  await nameplateToNeighbor(page)
  await inspect(page, 'ch1.neighbor', ['n1', 'n2', 'n3', 'n4', 'n5'])
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.see_photo'])

  // --- ถนนร้านค้า ---
  await residentialToStreet(page)
  await streetToShopWindow(page)
  await inspect(page, 'ch1.shop_window', ['n1', 'n2', 'n3', 'n4'])

  await shopWindowToShopkeeper(page)
  await inspect(page, 'ch1.shopkeeper', ['photo1', 'photo2', 'photo3', 'photo4'])
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.read_register'])

  // --- วัด ---
  await streetToTemple(page)
  expect((await getAudio(page)).ambience).toBe('temple')

  await templeToPriest(page)
  await inspect(page, 'ch1.priest', ['n1', 'n2', 'n3', 'n4', 'n5'])
  await priestToCalendarSign(page)
  await inspect(page, 'ch1.calendar_sign', ['n1', 'n2'])

  // ประตูสุสานยังคล้องโซ่ : เดินผ่านไม่ได้
  await registerBoxToCemeteryGate(page)
  await page.waitForTimeout(300)
  expect((await getState(page)).y).toBeGreaterThanOrEqual(131)
  await inspect(page, 'ch1.cemetery_gate', ['n1', 'n2'])

  // ปริศนาเรียงแผ่นไม้ : ลำดับผิดก่อน แล้วเรียงให้ถูก
  await templeToRegisterBox(page)
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.ch1.register_box.locked'])
  await page.keyboard.press('e')
  await expect(page.getByTestId('puzzle-panel')).toBeVisible()
  await expect(page.getByTestId('puzzle-clues')).toContainText(th['item.calendar_note.name'])
  await expect(page.getByTestId('puzzle-sequence-item')).toHaveText([/卯月/, /睦月/, /弥生/, /如月/])

  await page.getByTestId('puzzle-submit').click()
  await expect(page.getByTestId('puzzle-feedback')).toHaveText(th['puzzle.temple_register.fail'])
  await expect(page.getByTestId('puzzle-attempts')).toContainText('1')

  for (let i = 0; i < 3; i++) await sequenceItem(page, 'kisaragi').getByTestId('puzzle-sequence-up').click()
  for (let i = 0; i < 2; i++) await sequenceItem(page, 'yayoi').getByTestId('puzzle-sequence-up').click()
  await expect(page.getByTestId('puzzle-sequence-item')).toHaveText([/如月/, /弥生/, /卯月/, /睦月/])
  await expect(sequenceItem(page, 'kisaragi').getByTestId('puzzle-sequence-up')).toBeDisabled()
  await page.getByTestId('puzzle-submit').click()

  await expect(page.getByTestId('puzzle-panel')).toHaveCount(0)
  await readLines(page, lines('ch1.register_opened', ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']))
  await expectNoDialogue(page)
  await expect(objective(page)).toHaveText(th['quest.ch1_empty_town.find_grave'])

  // --- สุสาน : ประตูเปิดแล้ว ---
  await registerBoxToCemeteryGate(page)
  await cemeteryGateToGrave(page)
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines('ch1.grave', ['n1', 'n2', 'n3', 'n4', 'n5']))
  await expectLine(page, th['dialogue.ch1.grave.n6'], th['character.girl'])
  await page.keyboard.press('e')

  // --- ฉากจบ Chapter ---
  const card = page.locator('[data-testid="chapter-card"][data-card="ch1_end"]')
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute('data-kind', 'ending')
  await expect(card).toContainText(th['card.ch1_end.line1'])
  await expect(page.getByTestId('card-summary')).toContainText(th['ui.card.evidence'])
  expect((await getAudio(page)).log).toEqual(expect.arrayContaining(['sfx:bell', 'sfx:quest', 'sfx:card']))

  // ปุ่มบนคีย์บอร์ดไม่ปิดฉากจบ ต้องเลือกจากปุ่มบนจอ
  await page.keyboard.press('e')
  await expect(card).toBeVisible()

  // เล่นต่อ : ฉากเปิดของ Chapter 2 แสดงต่อทันที แล้วภารกิจของ Chapter 2 ขึ้นบน HUD
  await page.getByTestId('card-explore').click()
  await dismissCard(page, 'ch2_title')
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.ch2_house.title'])

  // กระดานสืบสวนมีข้อสันนิษฐานของ Chapter 1 และภารกิจของ Chapter 1 อยู่ในหมวดสำเร็จ
  await openPanel(page, 'board')
  await page.locator('[data-hypothesis="ren_died"]').click()
  for (const id of ['death_register', 'ren_grave', 'shop_photo']) {
    await page.locator(`[data-testid="board-evidence"][data-item="${id}"]`).click()
  }
  await page.getByTestId('board-evaluate').click()
  await expect(page.getByTestId('board-result')).toHaveAttribute('data-verdict', 'contradicted')
  await closePanel(page)

  await openPanel(page, 'journal')
  await expect(
    page.locator('[data-testid="journal-quest"][data-quest="ch1_empty_town"]'),
  ).toHaveAttribute('data-completed', 'true')
  await closePanel(page)

  // กลับเมนูหลักจากเมนู : บันทึกอัตโนมัติแล้วมีปุ่มเล่นต่อ และเล่นต่อได้ที่เดิม
  await openPanel(page, 'menu')
  await page.getByTestId('menu-title').click()
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await expect(page.locator('#game-container canvas')).toHaveCount(0)
  await page.getByTestId('title-continue').click()
  await waitForMap(page, 'town_temple')
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.ch2_house.title'])
  expect(errors).toEqual([])
})

test('เสียง : เริ่มทำงานเมื่อผู้เล่นกด เปลี่ยนตามแผนที่ และจำระดับเสียงที่ตั้งไว้', async ({ page }) => {
  await openGame(page)

  // Browser ที่ไม่มี Web Audio (เช่น WebKit ของ Playwright บน Windows) : เกมต้องเล่นได้ตามปกติโดยไม่มีเสียง
  const supported = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window)
  const audio = await getAudio(page)
  expect(audio.state).toBe(supported ? 'running' : 'unavailable')
  expect(audio.ambience).toBe('station')
  expect(audio.log).toEqual(expect.arrayContaining(['sfx:card', 'sfx:item', 'ambience:station']))

  // เดินแล้วมีเสียงฝีเท้า เปิดปิดหน้าต่างมีเสียง
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(700)
  await page.keyboard.up('ArrowRight')
  await openPanel(page, 'menu')
  expect((await getAudio(page)).log).toEqual(expect.arrayContaining(['sfx:step', 'sfx:open']))

  // ปรับระดับเสียงและปิดเสียง
  await expect(page.getByTestId('volume-value')).toHaveText('70')
  await page.getByTestId('volume-slider').fill('30')
  await expect(page.getByTestId('volume-value')).toHaveText('30')
  await page.getByTestId('mute-toggle').click()
  await expect(page.getByTestId('mute-toggle')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('mute-toggle')).toHaveText(th['ui.menu.unmute'])
  await closePanel(page)

  // เปิดเกมใหม่ : ค่าที่ตั้งไว้ยังอยู่
  await page.reload()
  await page.getByTestId('title-continue').click()
  await waitForMap(page, 'station_platform')
  await openPanel(page, 'menu')
  await expect(page.getByTestId('volume-value')).toHaveText('30')
  await expect(page.getByTestId('mute-toggle')).toHaveAttribute('aria-pressed', 'true')
})
