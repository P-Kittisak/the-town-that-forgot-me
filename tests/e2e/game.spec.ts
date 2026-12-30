import { expect, test } from '@playwright/test'
import {
  expectLine,
  expectNoDialogue,
  getState,
  holdKeyUntil,
  holdKeyUntilMap,
  joystickMover,
  keyboardMover,
  moveTo,
  openGame,
  th,
  waitForMap,
  walkToNoticeBoard,
  walkToTelephone,
} from './helpers'

// การเดิน การชน บทสนทนา และการเปลี่ยนแผนที่ (ระบบของ Phase 1)

test('เริ่มเกมใหม่จากหน้าเมนูหลัก แล้วเข้าแผนที่ชานชาลาโดยไม่มี error', async ({ page }) => {
  const errors = await openGame(page)

  await expect(page.getByTestId('title-screen')).toHaveCount(0)
  await expect(page.locator('#game-container canvas')).toHaveCount(1)
  const state = await getState(page)
  expect(state.mapId).toBe('station_platform')
  expect(state.facing).toBe('down')
  expect(errors).toEqual([])
})

test('เดินด้วยปุ่ม WASD และลูกศรได้ และชนรางรถไฟแล้วไปต่อไม่ได้', async ({ page }) => {
  const errors = await openGame(page)
  const start = await getState(page)

  await holdKeyUntil(page, 'd', { axis: 'x', op: '>=', value: start.x + 24 })
  expect((await getState(page)).facing).toBe('right')
  await holdKeyUntil(page, 'a', { axis: 'x', op: '<=', value: start.x })
  expect((await getState(page)).facing).toBe('left')

  // กดขึ้นค้างนานกว่าที่ต้องใช้เดินถึงราง : ต้องหยุดที่ขอบชานชาลา ไม่เข้าไปในราง (y < 96)
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => (window.__ttfm?.getState().y ?? 999) <= 100)
  await page.waitForTimeout(600)
  await page.keyboard.up('ArrowUp')

  const blocked = await getState(page)
  expect(blocked.facing).toBe('up')
  expect(blocked.y).toBeCloseTo(100, 1)
  expect(errors).toEqual([])
})

test('ตรวจสอบกระดานประกาศแล้วอ่านบทสนทนาจนจบ', async ({ page }) => {
  const errors = await openGame(page)
  await walkToNoticeBoard(page)

  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.notice_board.n1'], th['character.ren'])

  // ระหว่างบทสนทนา ผู้เล่นเดินไม่ได้ และปุ่มเมนูบน HUD กดไม่ได้
  const before = await getState(page)
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(300)
  await page.keyboard.up('ArrowUp')
  expect((await getState(page)).y).toBe(before.y)
  await expect(page.getByTestId('hud-inventory')).toBeDisabled()

  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.notice_board.n2'], th['character.ren'])
  await page.keyboard.press('Space')
  await expectLine(page, th['dialogue.prologue.notice_board.n3'])
  await page.keyboard.press('Enter')

  // ปุ่มที่ใช้ปิดบทสนทนาต้องไม่เปิดบทสนทนาเดิมซ้ำ
  await expectNoDialogue(page)
  await page.waitForTimeout(300)
  await expectNoDialogue(page)

  await holdKeyUntil(page, 'ArrowUp', { axis: 'y', op: '<=', value: before.y - 10 })
  expect(errors).toEqual([])
})

test('ออกไปหน้าสถานี เลือกรับโทรศัพท์ แล้วเดินกลับเข้าชานชาลา', async ({ page }) => {
  const errors = await openGame(page)

  await holdKeyUntilMap(page, 'ArrowDown', 'station_front')
  expect((await getState(page)).y).toBeGreaterThan(40)
  await walkToTelephone(page)

  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.n1'])
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.n2'])
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.n3'], th['character.ren'])

  const choices = page.getByTestId('dialogue-choice')
  await expect(choices).toHaveText([
    th['dialogue.prologue.telephone.choice_answer'],
    th['dialogue.prologue.telephone.choice_ignore'],
  ])
  await expect(choices.nth(0)).toHaveAttribute('data-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await expect(choices.nth(1)).toHaveAttribute('data-selected', 'true')
  await page.keyboard.press('w')
  await expect(choices.nth(0)).toHaveAttribute('data-selected', 'true')

  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.answer1'])
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.answer2'], th['character.unknown'])
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.answer3'])
  await page.keyboard.press('e')
  await expectNoDialogue(page)

  // ตรวจสอบโทรศัพท์ซ้ำ : บทสนทนาเปลี่ยนตาม Story Flag
  await page.waitForTimeout(200)
  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.after'])
  await page.keyboard.press('e')
  await expectNoDialogue(page)

  // กลับเข้าประตูสถานี แล้วต้องไม่ถูกส่งวนกลับออกมาอีก
  await moveTo(page, keyboardMover(page), 'x', 272, 6)
  await holdKeyUntilMap(page, 'ArrowUp', 'station_platform')
  await page.waitForTimeout(600)
  await waitForMap(page, 'station_platform')
  expect((await getState(page)).facing).toBe('up')
  expect(errors).toEqual([])
})

test('เลือกตัวเลือกด้วยการคลิกได้', async ({ page }) => {
  await openGame(page)
  await holdKeyUntilMap(page, 'ArrowDown', 'station_front')
  await walkToTelephone(page)

  await page.keyboard.press('e')
  await expectLine(page, th['dialogue.prologue.telephone.n1'])
  await page.getByTestId('dialogue-box').click()
  await expectLine(page, th['dialogue.prologue.telephone.n2'])
  await page.getByTestId('dialogue-box').click()
  await expectLine(page, th['dialogue.prologue.telephone.n3'], th['character.ren'])

  await page.getByTestId('dialogue-choice').nth(1).click()
  await expectLine(page, th['dialogue.prologue.telephone.ignore1'])
})

test.describe('จอสัมผัส', () => {
  test('แสดงปุ่มสัมผัสเฉพาะบนอุปกรณ์จอสัมผัส', async ({ page, hasTouch }) => {
    await openGame(page)
    await expect(page.getByTestId('touch-joystick')).toHaveCount(hasTouch ? 1 : 0)
    await expect(page.getByTestId('touch-interact')).toHaveCount(hasTouch ? 1 : 0)
    await expect(page.getByTestId('controls-hint')).toHaveCount(hasTouch ? 0 : 1)
  })

  test('เดินด้วยจอยและกดปุ่มตรวจสอบเพื่ออ่านบทสนทนา', async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'ทดสอบเฉพาะอุปกรณ์จอสัมผัส')
    const errors = await openGame(page)

    await walkToNoticeBoard(page, joystickMover(page))

    // ปล่อยจอยแล้วผู้เล่นต้องหยุด (รอให้เกมประมวลผลการปล่อยก่อนอ่านตำแหน่ง)
    await page.waitForTimeout(150)
    const stopped = await getState(page)
    await page.waitForTimeout(300)
    expect(await getState(page)).toEqual(stopped)

    await page.getByTestId('touch-interact').tap()
    await expectLine(page, th['dialogue.prologue.notice_board.n1'], th['character.ren'])
    await expect(page.getByTestId('touch-joystick')).toHaveCount(0)

    await page.getByTestId('dialogue-box').tap()
    await expectLine(page, th['dialogue.prologue.notice_board.n2'], th['character.ren'])
    await page.getByTestId('dialogue-box').tap()
    await expectLine(page, th['dialogue.prologue.notice_board.n3'])
    await page.getByTestId('dialogue-box').tap()

    await expectNoDialogue(page)
    await expect(page.getByTestId('touch-joystick')).toHaveCount(1)

    // เปิดกระเป๋าด้วยการแตะปุ่มบน HUD ปุ่มสัมผัสต้องหายไประหว่างเปิดหน้าต่าง
    await page.getByTestId('hud-inventory').tap()
    await expect(page.getByTestId('inventory-panel')).toBeVisible()
    await expect(page.getByTestId('touch-joystick')).toHaveCount(0)
    await page.getByTestId('panel-close').tap()
    await expect(page.getByTestId('touch-joystick')).toHaveCount(1)
    expect(errors).toEqual([])
  })
})
