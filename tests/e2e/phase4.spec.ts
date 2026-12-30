import { expect, test, type Page } from '@playwright/test'
import {
  closePanel,
  dismissCard,
  enterCode,
  expectLine,
  expectNoDialogue,
  getAudio,
  getState,
  holdKeyUntilDialogue,
  keyboardMover,
  moveTo,
  openPanel,
  openTitle,
  readLines,
  startAt,
  th,
  waitForMap,
  waitForPlayerAt,
  walkToMap,
} from './helpers'

// ระบบของ Phase 4 : Memory Fragment, เส้นเรื่องแยก, ถนนที่วนกลับ, ฉากจบและรายการฉากจบ
// เนื้อเรื่องทั้งเกมถูกเล่นจนจบทุกฉากจบใน Unit Test ; ที่นี่ตรวจว่าระบบทำงานจริงบน Browser ด้วยการกดปุ่มจริง

const lines = (prefix: string, ids: string[]) => ids.map((id) => `dialogue.${prefix}.${id}`)

async function inspect(page: Page, prefix: string, ids: string[]) {
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines(prefix, ids))
  await expectNoDialogue(page)
}

// ตรวจเป้าหมายภารกิจจากหน้าบันทึกภารกิจ
// (Test ข้ามมาเริ่มกลางเรื่อง ภารกิจของ Prologue ยังค้างอยู่ แถบภารกิจบน HUD จึงยังแสดงของ Prologue)
async function expectObjective(page: Page, objectiveId: string, done: boolean) {
  await openPanel(page, 'journal')
  await expect(
    page.locator(`[data-testid="journal-objective"][data-objective="${objectiveId}"]`),
  ).toHaveAttribute('data-done', String(done))
  await closePanel(page)
}

const choice = (page: Page, text: string) =>
  page.getByTestId('dialogue-choice').filter({ hasText: text })

test('Chapter 2 : ไขลิ้นชัก เข้าไปในความทรงจำผ่านรูปครอบครัว แล้วกลับออกมาที่เดิม', async ({ page }) => {
  test.setTimeout(150_000)
  const errors = await startAt(
    page,
    [{ giveItem: 'house_key' }, { startQuest: 'ch2_house' }],
    { mapId: 'house_interior', spawnId: 'entrance' },
  )
  const mover = keyboardMover(page)
  expect((await getAudio(page)).ambience).toBe('house')

  // รูปครอบครัวบนผนังด้านใน (เดินอ้อมโต๊ะกินข้าว)
  await moveTo(page, mover, 'x', 280)
  await moveTo(page, mover, 'y', 88)
  await moveTo(page, mover, 'x', 232, 4)
  await mover('up', { axis: 'y', op: '<=', value: 69 })
  await inspect(page, 'ch2.family_photo', ['n1', 'n2', 'n3'])

  // โต๊ะ (4 ที่) และชั้นรองเท้า (5 คู่)
  await mover('down', { axis: 'y', op: '>=', value: 107 })
  await inspect(page, 'ch2.table', ['n1', 'n2'])
  await moveTo(page, mover, 'y', 88)
  await moveTo(page, mover, 'x', 136)
  await mover('down', { axis: 'y', op: '>=', value: 155 })
  await inspect(page, 'ch2.shoes', ['n1', 'n2'])

  // ลิ้นชัก : รหัสคือจำนวนคนที่ รูป โต๊ะ และประตู จำได้
  await moveTo(page, mover, 'y', 136, 4)
  await moveTo(page, mover, 'x', 344)
  await mover('up', { axis: 'y', op: '<=', value: 85 })
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.ch2.drawer.locked'])
  await page.keyboard.press('e')
  await expect(page.getByTestId('puzzle-clues')).toContainText(th['item.table_note.name'])
  await enterCode(page, '345')
  await readLines(page, lines('ch2.drawer_opened', ['n1', 'n2', 'n3', 'n4']))
  await expectNoDialogue(page)
  await expectObjective(page, 'count_family', true)
  await expectObjective(page, 'touch_photo', false)

  // ดูรูปอีกครั้ง : ถูกดึงเข้าไปในความทรงจำ
  await moveTo(page, mover, 'y', 100)
  await moveTo(page, mover, 'x', 232, 4)
  await mover('up', { axis: 'y', op: '<=', value: 69 })
  const beforeMemory = await getState(page)
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines('ch2.family_photo', ['glow1', 'glow2']))
  await waitForMap(page, 'memory_house')
  await expect(page.getByTestId('memory-banner')).toHaveText(th['ui.memory.banner'])
  const audio = await getAudio(page)
  expect(audio.ambience).toBe('memory')
  expect(audio.log).toContain('sfx:memory')

  // ในความทรงจำ : ยุยเป็นพี่สาว เลือกคำตอบด้วยการคลิก
  await moveTo(page, mover, 'y', 136, 3)
  await mover('right', { axis: 'x', op: '>=', value: 269 })
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines('ch2.mem_yui', ['n1', 'n2']))
  await expectLine(page, th['dialogue.ch2.mem_yui.n3'], th['character.yui'])
  await choice(page, th['dialogue.ch2.mem_yui.n3.kind']).click()
  await readLines(page, lines('ch2.mem_yui', ['n4a', 'n5']))
  await expectNoDialogue(page)

  // เดินออกประตูบ้านในความทรงจำ : กลับมายืนหน้ารูปที่เดิม
  await moveTo(page, mover, 'x', 240, 4)
  await walkToMap(page, 'down', 'house_interior')
  await waitForPlayerAt(page, beforeMemory.x, beforeMemory.y)
  await expect(page.getByTestId('memory-banner')).toHaveCount(0)
  expect((await getState(page)).facing).toBe('up')

  // รูปในบ้านจริงเปลี่ยนไป : จบ Chapter 2 แล้วเปิด Chapter 3
  await inspect(page, 'ch2.family_photo', ['changed1', 'changed2', 'changed3'])
  const card = page.locator('[data-testid="chapter-card"][data-card="ch2_end"]')
  await expect(card).toBeVisible()
  await page.getByTestId('card-explore').click()
  await dismissCard(page, 'ch3_title')
  await expectObjective(page, 'see_change', true)
  await expectObjective(page, 'go_shrine', false)
  expect(errors).toEqual([])
})

test('Chapter 6 : ถนนวนกลับมาที่เดิมจนกว่าจะเดินถูกลำดับ แล้วถึงใจกลางของอีกฟากหนึ่ง', async ({ page }) => {
  test.slow()
  const errors = await startAt(page, [{ startQuest: 'ch6_other' }], { mapId: 'other_side', spawnId: 'center' })

  // ออกทางเหนือก่อน : ผิดลำดับ กลับมาที่กลางถนน
  await holdKeyUntilDialogue(page, 'ArrowUp')
  await readLines(page, ['dialogue.ch6.exit_north.wrong'])
  await waitForPlayerAt(page, 272, 136)
  expect((await getState(page)).mapId).toBe('other_side')

  // ตะวันตก แล้วเหนือ แล้วตะวันออก ตามที่เด็กหญิงร่มแดงชี้
  await holdKeyUntilDialogue(page, 'ArrowLeft')
  await readLines(page, ['dialogue.ch6.exit_west.right'])
  await waitForPlayerAt(page, 272, 136)
  await holdKeyUntilDialogue(page, 'ArrowUp')
  await readLines(page, ['dialogue.ch6.exit_north.right'])
  await waitForPlayerAt(page, 272, 136)
  await holdKeyUntilDialogue(page, 'ArrowRight')
  await readLines(page, ['dialogue.ch6.exit_east.right'])
  await waitForMap(page, 'other_core')
  await expectObjective(page, 'follow', true)
  await expectObjective(page, 'face', false)
  expect(errors).toEqual([])
})

test('ฉากจบ : เลือกคำตอบสุดท้าย เห็นฉากจบ รายการฉากจบถูกจำไว้ และรอบใหม่บทสนทนาเปลี่ยน', async ({ page }) => {
  test.slow()
  const errors = await startAt(
    page,
    [{ setFlag: 'chapter8.started' }, { startQuest: 'ch8_last' }, { addFlag: 'yuiTrust', amount: 2 }],
    { mapId: 'memory_night', spawnId: 'start' },
  )

  // เดินขึ้นไปหายุยที่หน้าศาลเจ้า
  await keyboardMover(page)('up', { axis: 'y', op: '<=', value: 145 })
  await page.waitForTimeout(150)
  await page.keyboard.press('e')
  await readLines(page, lines('ch8.yui', ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']))
  await expectLine(page, th['dialogue.ch8.yui.n7'], th['character.yui'])

  // ตัวเลือกที่ขึ้นกับตัวแปรเนื้อเรื่อง : มีคำสัญญา (ยุยไว้ใจ) แต่ไม่มีทางของเร็นอีกคน
  await expect(page.getByTestId('dialogue-choice')).toHaveText([
    th['dialogue.ch8.yui.n7.truth'],
    th['dialogue.ch8.yui.n7.stay'],
    th['dialogue.ch8.yui.n7.promise'],
  ])
  await choice(page, th['dialogue.ch8.yui.n7.stay']).click()
  await readLines(page, ['dialogue.ch8.yui.e_stay'])

  // ฉากจบของเกม : กลับเมนูหลักได้อย่างเดียว
  const card = page.locator('[data-testid="chapter-card"][data-card="end_loop"]')
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute('data-kind', 'finale')
  await expect(card).toContainText('THE LOOP')
  await expect(page.getByTestId('card-explore')).toHaveCount(0)
  await page.getByTestId('card-title').click()

  // หน้าเมนูหลักแสดงฉากจบที่พบ 1 จาก 5
  await expect(page.getByTestId('title-screen')).toBeVisible()
  const found = page.locator('[data-testid="ending-entry"][data-found="true"]')
  await expect(found).toHaveText([th['ending.loop.name']])
  await expect(page.getByTestId('ending-entry')).toHaveCount(5)

  // ปิดแล้วเปิดเกมใหม่ : รายการยังอยู่ และเกมรอบใหม่มีบทที่เปลี่ยนไป
  await page.reload()
  await expect(found).toHaveText([th['ending.loop.name']])
  // มี Save อยู่แล้ว : เริ่มเกมใหม่ต้องยืนยันก่อน
  await page.getByTestId('title-new-game').click()
  await expect(page.getByTestId('title-new-game-warning')).toBeVisible()
  await page.getByTestId('title-new-game-confirm').click()
  await dismissCard(page, 'prologue_title')
  await waitForMap(page, 'station_platform')
  await page.evaluate(() => window.__ttfm?.applyEffects([{ startDialogue: 'station_master' }]))
  await expectLine(page, th['dialogue.prologue.station_master.loop1'], th['character.station_master'])
  expect(errors).toEqual([])
})

test('หน้าเมนูหลักไม่แสดงรายการฉากจบเมื่อยังไม่เคยเล่นจบ', async ({ page }) => {
  await openTitle(page)
  await expect(page.getByTestId('ending-gallery')).toHaveCount(0)
})
