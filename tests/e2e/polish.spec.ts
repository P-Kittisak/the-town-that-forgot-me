import { expect, test, type Page } from '@playwright/test'
import {
  closePanel,
  converse,
  dismissCard,
  getState,
  waitForAutosave,
  holdKeyUntil,
  keyboardMover,
  moveTo,
  openGame,
  openPanel,
  openTitle,
  startAt,
  th,
  waitForMap,
  walkToMap,
  walkToNoticeBoard,
} from './helpers'

// งานของ Phase 5 : Save / Load ในกรณีปกติและผิดปกติ, การปรับปรุงหน้าจอ

const slot = (page: Page, id: string) => page.locator(`[data-testid="save-slot"][data-slot="${id}"]`)

test.describe('Save / Load', () => {
  test('บันทึกทับต้องยืนยัน ยกเลิกได้ และลบ Save ได้', async ({ page }) => {
    await openGame(page)
    await openPanel(page, 'menu')
    const slot1 = slot(page, 'slot1')

    // ช่องว่าง : บันทึกได้ทันที
    await slot1.getByTestId('save-slot-save').click()
    await expect(slot1).toHaveAttribute('data-filled', 'true')
    const firstSave = await slot1.textContent()

    // ช่องที่มีข้อมูล : ถามก่อน ยกเลิกแล้วข้อมูลเดิมยังอยู่
    await slot1.getByTestId('save-slot-save').click()
    await expect(slot1.getByTestId('save-slot-question')).toHaveText(th['ui.save.confirm_overwrite'])
    await slot1.getByTestId('save-slot-cancel').click()
    await expect(slot1.getByTestId('save-slot-question')).toHaveCount(0)
    expect(await slot1.textContent()).toBe(firstSave)

    // ยืนยันบันทึกทับ
    await slot1.getByTestId('save-slot-save').click()
    await slot1.getByTestId('save-slot-confirm').click()
    await expect(slot1.getByTestId('save-slot-question')).toHaveCount(0)
    await expect(slot1).toHaveAttribute('data-filled', 'true')

    // ลบ : ถามก่อน ยืนยันแล้วช่องว่าง
    await slot1.getByTestId('save-slot-delete').click()
    await expect(slot1.getByTestId('save-slot-question')).toHaveText(th['ui.save.confirm_delete'])
    await slot1.getByTestId('save-slot-confirm').click()
    await expect(slot1).toHaveAttribute('data-filled', 'false')
    await expect(slot1).toContainText(th['ui.save.empty'])
    await expect(slot1.getByTestId('save-slot-load')).toBeDisabled()
  })

  test('Save ที่ข้อมูลเสียหาย : แสดงให้รู้ โหลดไม่ได้ ช่องอื่นและตัวเกมไม่กระทบ ลบทิ้งได้', async ({ page }) => {
    const errors = await openGame(page)
    await waitForAutosave(page)

    // เขียนข้อมูลขยะลงช่อง 2 ของที่เก็บจริง
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('the-town-that-forgot-me')
          open.onerror = () => reject(open.error)
          open.onsuccess = () => {
            const transaction = open.result.transaction('saves', 'readwrite')
            transaction.objectStore('saves').put({ version: 1, state: 'garbage' }, 'slot2')
            transaction.oncomplete = () => resolve()
            transaction.onerror = () => reject(transaction.error)
          }
        }),
    )

    await openPanel(page, 'menu')
    const broken = slot(page, 'slot2')
    await expect(broken).toHaveAttribute('data-corrupted', 'true')
    await expect(broken).toContainText(th['ui.save.corrupted'])
    await expect(broken.getByTestId('save-slot-load')).toBeDisabled()
    // ช่องบันทึกอัตโนมัติยังใช้ได้ตามปกติ
    await expect(slot(page, 'auto')).toHaveAttribute('data-filled', 'true')
    await expect(slot(page, 'auto').getByTestId('save-slot-load')).toBeEnabled()

    await broken.getByTestId('save-slot-delete').click()
    await broken.getByTestId('save-slot-confirm').click()
    await expect(broken).toHaveAttribute('data-corrupted', 'false')
    await expect(broken).toContainText(th['ui.save.empty'])

    // หน้าเมนูหลักยังเล่นต่อได้จาก Save ที่ดี
    await page.reload()
    await page.getByTestId('title-continue').click()
    await waitForMap(page, 'station_platform')
    expect(errors).toEqual([])
  })

  test('Browser ไม่ให้เก็บข้อมูล : เกมยังเล่นได้ แจ้งว่าบันทึกไม่สำเร็จครั้งเดียว', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new Error('ที่เก็บข้อมูลถูกปิด (จำลอง)')
      }
    })
    const errors = await openTitle(page)

    // ไม่มี Save ให้เล่นต่อ แต่เริ่มเกมใหม่ได้
    await expect(page.getByTestId('title-continue')).toHaveCount(0)
    await page.getByTestId('title-new-game').click()
    await dismissCard(page, 'prologue_title')
    await waitForMap(page, 'station_platform')

    const failed = page.getByTestId('toast').filter({ hasText: th['toast.save_failed'] })
    await expect(failed).toHaveCount(1)

    // เดินและเปลี่ยนแผนที่ได้ตามปกติ และไม่แจ้งซ้ำทุกแผนที่
    await holdKeyUntil(page, 'ArrowRight', { axis: 'x', op: '>=', value: 372 })
    await holdKeyUntil(page, 'ArrowLeft', { axis: 'x', op: '<=', value: 352 })
    await walkToMap(page, 'down', 'station_front')
    await page.waitForTimeout(4000)
    await expect(failed).toHaveCount(0)

    // เมนูบอกตรงๆ ว่าใช้ที่เก็บ Save ไม่ได้ ไม่ปล่อยให้รายการว่างเฉยๆ
    await openPanel(page, 'menu')
    await expect(page.getByTestId('save-unavailable')).toHaveText(th['ui.save.unavailable'])
    await expect(page.getByTestId('save-slot')).toHaveCount(0)
    await closePanel(page)
    // ข้อผิดพลาดถูกจัดการทั้งหมด ไม่มีตัวไหนหลุดเป็นข้อผิดพลาดของหน้าเว็บ
    expect(errors).toEqual([])
  })

  test('สลับแอปหรือซ่อนแท็บ : บันทึกตำแหน่งล่าสุดทันที ไม่รอถึงจุดบันทึกถัดไป', async ({ page }) => {
    await openGame(page)
    await waitForAutosave(page)
    await walkToNoticeBoard(page)
    // รอให้ตัวละครหยุดสนิทก่อนจดตำแหน่ง
    await page.waitForTimeout(250)
    const before = await getState(page)

    // จำลองการซ่อนแท็บ
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    // มีเครื่องหมายบอกผู้เล่นว่าบันทึกแล้ว
    await expect(page.getByTestId('autosave-indicator')).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const request = indexedDB.open('the-town-that-forgot-me')
              request.onsuccess = () => {
                const read = request.result.transaction('saves').objectStore('saves').get('auto')
                read.onsuccess = () => resolve((read.result as { state: { location: { x: number } } }).state.location.x)
              }
            }),
        ),
      )
      .toBeCloseTo(before.x, 0)

    await page.reload()
    await page.getByTestId('title-continue').click()
    await waitForMap(page, 'station_platform')
    const after = await getState(page)
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(after.y).toBeCloseTo(before.y, 0)
  })

  test('บันทึกระหว่างอยู่ในความทรงจำ ปิดเปิดเกมแล้วยังออกจากความทรงจำกลับไปที่เดิมได้', async ({ page }) => {
    await startAt(page, [{ giveItem: 'house_key' }, { startQuest: 'ch2_house' }], {
      mapId: 'house_interior',
      spawnId: 'entrance',
    })
    const mover = keyboardMover(page)
    await moveTo(page, mover, 'x', 300)
    const before = await getState(page)

    await page.evaluate(() => window.__ttfm?.applyEffects([{ enterMemory: 'memory_house' }]))
    await waitForMap(page, 'memory_house')
    await openPanel(page, 'menu')
    await slot(page, 'slot1').getByTestId('save-slot-save').click()
    await expect(slot(page, 'slot1')).toContainText(th['map.memory_house'])

    await page.reload()
    await page.getByTestId('title-load').click()
    await slot(page, 'slot1').getByTestId('save-slot-load').click()
    await waitForMap(page, 'memory_house')
    await expect(page.getByTestId('memory-banner')).toBeVisible()

    // เดินออกประตู : กลับไปตำแหน่งในบ้านจริงที่ยืนอยู่ก่อนเข้าความทรงจำ
    await moveTo(page, mover, 'x', 240, 4)
    await walkToMap(page, 'down', 'house_interior')
    const after = await getState(page)
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(after.y).toBeCloseTo(before.y, 0)
    await expect(page.getByTestId('memory-banner')).toHaveCount(0)
  })
})

test.describe('หน้าจอ', () => {
  test('ย้อนอ่านบทสนทนาที่ผ่านมา พร้อมตัวเลือกที่เลือกไป', async ({ page }) => {
    await openGame(page)
    await openPanel(page, 'journal')
    await page.getByTestId('journal-tab-history').click()
    await expect(page.getByTestId('journal-panel')).toContainText(th['ui.journal.history_empty'])
    await closePanel(page)

    await converse(page, 'station_notice_board')
    await converse(page, 'public_telephone', ['dialogue.prologue.telephone.choice_ignore'])

    await openPanel(page, 'journal')
    await page.getByTestId('journal-tab-history').click()
    const entries = page.getByTestId('history-entry')
    await expect(entries).toHaveCount(8)
    // ล่าสุดอยู่บนสุด
    await expect(entries.first()).toContainText(th['dialogue.prologue.telephone.ignore2'])
    await expect(entries.last()).toContainText(th['dialogue.prologue.notice_board.n1'])
    await expect(page.getByTestId('history-choice')).toHaveText(
      `▸ ${th['dialogue.prologue.telephone.choice_ignore']}`,
    )

    // กลับไปแท็บภารกิจได้
    await page.getByTestId('journal-tab-quests').click()
    await expect(page.getByTestId('journal-quest')).toHaveCount(1)
  })

  test('ตั้งค่าได้จากหน้าเมนูหลัก และเริ่มเกมใหม่ทับ Save ต้องยืนยัน', async ({ page }) => {
    await openTitle(page)
    await page.getByTestId('title-settings').click()
    await page.getByTestId('volume-slider').fill('45')
    await expect(page.getByTestId('volume-value')).toHaveText('45')
    await page.getByTestId('language-toggle').click()
    await expect(page.getByTestId('title-back')).toHaveText('Back')
    await page.getByTestId('language-toggle').click()
    await page.getByTestId('title-back').click()

    // ยังไม่มี Save : เริ่มได้ทันที
    await page.getByTestId('title-new-game').click()
    await dismissCard(page, 'prologue_title')
    await waitForMap(page, 'station_platform')
    await waitForAutosave(page)

    // มี Save แล้ว : ถามก่อน และถอยกลับได้
    await page.reload()
    await page.getByTestId('title-new-game').click()
    await expect(page.getByTestId('title-new-game-warning')).toHaveText(th['ui.title.new_game_warning'])
    await page.getByTestId('title-back').click()
    await expect(page.getByTestId('title-continue')).toBeVisible()

    // ค่าที่ตั้งไว้บนหน้าเมนูหลักยังอยู่
    await page.getByTestId('title-settings').click()
    await expect(page.getByTestId('volume-value')).toHaveText('45')
  })

  test('ปุ่มบน HUD ไม่ค้าง Focus : กด Space หลังปิดหน้าต่างไม่เปิดหน้าต่างซ้ำ', async ({ page }) => {
    await openGame(page)
    await page.getByTestId('hud-inventory').click()
    await expect(page.getByTestId('inventory-panel')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('inventory-panel')).toHaveCount(0)

    await page.keyboard.press('Space')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
    await expect(page.getByTestId('inventory-panel')).toHaveCount(0)

    // และ Space ยังใช้ตรวจสอบวัตถุตรงหน้าได้ตามปกติ
    await walkToNoticeBoard(page)
    await page.waitForTimeout(150)
    await page.keyboard.press('Space')
    await expect(page.getByTestId('dialogue-box')).toBeVisible()
  })

  test('จอสัมผัส : ปรับขนาดปุ่มได้และจำไว้ มีคำแนะนำให้หมุนจอเมื่อถือแนวตั้ง', async ({ page, hasTouch }) => {
    await openTitle(page)
    await expect(page.getByTestId('rotate-hint')).toHaveCount(hasTouch ? 1 : 0)
    test.skip(!hasTouch, 'ทดสอบเฉพาะอุปกรณ์จอสัมผัส')
    await expect(page.getByTestId('rotate-hint')).toBeVisible()

    await page.getByTestId('title-new-game').click()
    await dismissCard(page, 'prologue_title')
    await waitForMap(page, 'station_platform')
    await waitForAutosave(page)
    const controls = page.getByTestId('touch-controls')
    await expect(controls).toHaveAttribute('data-size', 'medium')
    const medium = await page.getByTestId('touch-joystick').boundingBox()

    await openPanel(page, 'menu')
    await expect(page.getByTestId('controls-help')).toHaveText(th['ui.menu.help_touch'])
    await page.getByTestId('touch-size-large').tap()
    await closePanel(page)
    await expect(controls).toHaveAttribute('data-size', 'large')
    const large = await page.getByTestId('touch-joystick').boundingBox()
    expect(large?.width ?? 0).toBeGreaterThan(medium?.width ?? 0)

    await page.reload()
    await page.getByTestId('title-continue').click()
    await waitForMap(page, 'station_platform')
    await expect(controls).toHaveAttribute('data-size', 'large')
  })
})
