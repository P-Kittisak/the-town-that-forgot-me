import { expect, test } from '@playwright/test'
import {
  converse,
  dismissCard,
  driveDialogue,
  enterCode,
  nextChapter,
  openGame,
  openPanel,
  solveSequence,
  th,
  travelTo,
  waitForMap,
  waitForPlayerAt,
} from './helpers'

// เล่นทั้งเกมจาก Prologue ถึงฉากจบลับบน Browser จริง ผ่านหน้าจอจริงทุกส่วน
// (กล่องบทสนทนา, ตัวเลือก, ปริศนา, ฉาก Chapter, ความทรงจำ, ทุกแผนที่ถูกโหลดจริง)
// ไม่เดินด้วยปุ่ม : บทสนทนาถูกเริ่มเหมือนผู้เล่นกดตรวจสอบ และย้ายแผนที่เหมือนเดินผ่านทางออก
// การเดินไปถึงทุกจุดถูกตรวจใน Unit Test ของแผนที่ และ Test ที่เดินจริงของแต่ละระบบ

const telephone = (id: string) => `dialogue.prologue.telephone.${id}`

test('เล่นทั้งเกมผ่านหน้าจอจริง เก็บหลักฐานลับครบ ได้ฉากจบ THE PLAYER', async ({ page }) => {
  test.setTimeout(420_000)
  const errors = await openGame(page)

  // ---------- Prologue ----------
  await converse(page, 'station_bench')
  await converse(page, 'station_timetable')
  await converse(page, 'station_locker')
  await enterCode(page, '2352')
  await driveDialogue(page)
  await travelTo(page, 'station_front', 'from_platform')
  await converse(page, 'public_telephone', [telephone('choice_answer')])
  await converse(page, 'prologue_leave')
  await dismissCard(page, 'ch1_title')
  await waitForMap(page, 'town_street')

  // ---------- Chapter 1 ----------
  await travelTo(page, 'town_residential', 'from_street')
  for (const id of ['ch1_house_door', 'ch1_nameplate', 'ch1_neighbor']) await converse(page, id)
  await travelTo(page, 'town_street', 'from_residential')
  for (const id of ['ch1_shop_window', 'ch1_shopkeeper']) await converse(page, id)
  await travelTo(page, 'town_temple', 'from_street')
  for (const id of ['ch1_priest', 'ch1_calendar_sign', 'ch1_register_box']) await converse(page, id)
  await solveSequence(page, [['kisaragi', 3], ['yayoi', 2]])
  await driveDialogue(page)
  await converse(page, 'ch1_grave')
  await nextChapter(page, 'ch1_end', 'ch2_title')

  // ---------- Chapter 2 ----------
  await converse(page, 'ch1_grave')
  await travelTo(page, 'town_residential', 'from_street')
  await converse(page, 'ch1_house_door')
  await waitForMap(page, 'house_interior')
  for (const id of ['ch2_family_photo', 'ch2_table', 'ch2_shoes', 'ch2_futon', 'ch2_drawer']) {
    await converse(page, id)
  }
  await enterCode(page, '345')
  await driveDialogue(page)
  await converse(page, 'ch2_family_photo')
  await waitForMap(page, 'memory_house')
  await expect(page.getByTestId('memory-banner')).toBeVisible()
  await converse(page, 'ch2_mem_mother')
  await converse(page, 'ch2_mem_yui', ['dialogue.ch2.mem_yui.n3.kind'])
  await page.evaluate(() => window.__ttfm?.applyEffects([{ leaveMemory: true }]))
  await waitForMap(page, 'house_interior')
  await converse(page, 'ch2_family_photo')
  await nextChapter(page, 'ch2_end', 'ch3_title')

  // ---------- Chapter 3 ----------
  await travelTo(page, 'old_shrine', 'from_town')
  await converse(page, 'ch3_hina', ['dialogue.ch3.hina.n4.believe'])
  for (const tree of ['pine', 'plum', 'bamboo', 'cherry']) await converse(page, `ch3_torii_${tree}`)
  await converse(page, 'ch3_ema')
  await converse(page, 'ch3_offering_box')
  await solveSequence(page, [['pine', 2], ['bamboo', 1]])
  await driveDialogue(page)
  await converse(page, 'ch3_hina', ['dialogue.ch3.hina.log2.gentle'])
  await nextChapter(page, 'ch3_end', 'ch4_title')

  // ---------- Chapter 4 ----------
  await travelTo(page, 'station_front', 'from_town')
  await converse(page, 'public_telephone', ['dialogue.ch4.call.c5.why'])
  await converse(page, 'public_telephone')
  await nextChapter(page, 'ch4_end', 'ch5_title')
  await travelTo(page, 'station_platform', 'from_front')
  await converse(page, 'station_timetable')

  // ---------- Chapter 5 ----------
  await travelTo(page, 'town_residential', 'from_street')
  await converse(page, 'ch5_school_gate')
  await waitForMap(page, 'memory_school')
  for (const id of ['ch5_blackboard', 'ch5_register', 'ch5_desk17', 'ch5_desk16', 'ch5_hina_student', 'ch5_cabinet']) {
    await converse(page, id)
  }
  await enterCode(page, '0715')
  await driveDialogue(page, ['dialogue.ch5.video.n3.warm'])
  await nextChapter(page, 'ch5_end', 'ch6_title')
  await waitForMap(page, 'other_side')
  await expect(page.getByTestId('memory-banner')).toHaveCount(0)

  // ---------- Chapter 6 ----------
  await converse(page, 'ch6_sign')
  for (const direction of ['west', 'north']) {
    await converse(page, `ch6_exit_${direction}`)
    await waitForPlayerAt(page, 272, 136)
  }
  await converse(page, 'ch6_exit_east')
  await waitForMap(page, 'other_core')
  await converse(page, 'ch6_other_ren', ['dialogue.ch6.other_ren.n5.ask'])
  await nextChapter(page, 'ch6_end', 'ch7_title')
  await converse(page, 'ch7_kuroda_core')
  await waitForMap(page, 'underground')

  // ---------- Chapter 7 ----------
  await converse(page, 'ch7_kuroda')
  for (const log of ['festival', 'alarm', 'yui', 'save']) await converse(page, `ch7_log_${log}`)
  await converse(page, 'ch7_core_door')
  await solveSequence(page, [['festival', 2], ['yui', 1]])
  await driveDialogue(page)
  await converse(page, 'ch7_secret_log')
  await converse(page, 'ch7_core')
  await nextChapter(page, 'ch7_end', 'ch8_title')

  // ---------- Chapter 8 ----------
  await converse(page, 'ch7_core')
  await waitForMap(page, 'memory_night')
  await converse(page, 'ch8_mother')
  await converse(page, 'ch8_girl')

  // ก่อนคำตอบสุดท้าย : ทุกภารกิจก่อนหน้าสำเร็จ และกระเป๋ามีเศษความทรงจำ 2 ชิ้น
  await openPanel(page, 'journal')
  await expect(page.locator('[data-testid="journal-quest"][data-completed="true"]')).toHaveCount(8)
  await expect(page.locator('[data-testid="journal-quest"][data-completed="false"]')).toHaveCount(1)
  await page.getByTestId('panel-close').click()
  await openPanel(page, 'inventory')
  await expect(page.getByTestId('inventory-tab-memory')).toContainText('(2)')
  await page.getByTestId('panel-close').click()

  await converse(page, 'ch8_yui', ['dialogue.ch8.yui.n7.truth'])

  // ---------- ฉากจบ ----------
  const finale = page.locator('[data-testid="chapter-card"][data-card="end_player"]')
  await expect(finale).toBeVisible()
  await expect(finale).toContainText('THE PLAYER')
  await page.getByTestId('card-title').click()
  await expect(page.locator('[data-testid="ending-entry"][data-found="true"]')).toHaveText([
    th['ending.player.name'],
  ])

  // Save สุดท้ายบอกว่าเล่นจบแล้วด้วยฉากจบไหน
  await page.getByTestId('title-load').click()
  await expect(page.locator('[data-testid="save-slot"][data-slot="auto"]')).toContainText('THE PLAYER')
  expect(errors).toEqual([])
})
