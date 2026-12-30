import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { Effect } from '../../src/engine/state/types'
import type { DebugState } from '../../src/types/global'
import type { WorldPosition } from '../../src/types/world'

type StringTable = Record<string, string>

const readTable = (language: string): StringTable =>
  JSON.parse(readFileSync(`public/data/localization/${language}.json`, 'utf8')) as StringTable

export const th = readTable('th')
export const en = readTable('en')

type Axis = 'x' | 'y'
type Direction = 'left' | 'right' | 'up' | 'down'
export type PositionCheck = { axis: Axis; op: '<=' | '>='; value: number }

// วิธีพาผู้เล่นเดินไปทางหนึ่งจนถึงตำแหน่งที่กำหนด (คีย์บอร์ด หรือ จอยบนจอ)
export type Mover = (direction: Direction, check: PositionCheck) => Promise<void>

export async function getState(page: Page): Promise<DebugState> {
  const state = await page.evaluate(() => window.__ttfm?.getState() ?? null)
  if (!state) throw new Error('เกมยังไม่เริ่ม')
  return state
}

// เปิดหน้าเมนูหลัก ; คืนรายการ Error ของหน้าเว็บให้ Test ตรวจตอนจบ
export async function openTitle(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByTestId('title-screen')).toBeVisible()
  return errors
}

// รอจนเกมบันทึกอัตโนมัติแล้วอย่างน้อยตามจำนวนครั้งที่ระบุ นับตั้งแต่เปิดหน้าเว็บ
// (เครื่องหมายบันทึกบนจอขึ้นแค่ชั่วครู่ จึงใช้ตัวนับที่ HUD เก็บไว้แทน)
export async function waitForAutosave(page: Page, atLeast = 1): Promise<void> {
  await expect
    .poll(async () => Number(await page.getByTestId('hud').getAttribute('data-autosaves')))
    .toBeGreaterThanOrEqual(atLeast)
}

// ปิดฉากเปิด Chapter ที่แสดงอยู่ (คลิกที่ใดก็ได้บนฉาก)
export async function dismissCard(page: Page, cardId: string): Promise<void> {
  const card = page.locator(`[data-testid="chapter-card"][data-card="${cardId}"]`)
  await expect(card).toBeVisible()
  await card.click()
  await expect(page.getByTestId('chapter-card')).toHaveCount(0)
}

// เปิดเกมแล้วเริ่มเกมใหม่ ผ่านฉากเปิด Prologue รอจนผู้เล่นอยู่ในแผนที่แรก
export async function openGame(page: Page): Promise<string[]> {
  const errors = await openTitle(page)
  await page.getByTestId('title-new-game').click()
  await dismissCard(page, 'prologue_title')
  await waitForMap(page, 'station_platform')
  return errors
}

// ข้ามไปเริ่ม Chapter 1 ที่ถนนร้านค้า โดยตั้งสถานะเหมือนเล่น Prologue จบแล้ว (ใช้ช่องทางสำหรับ Test)
export async function startChapter1(page: Page): Promise<string[]> {
  const errors = await openGame(page)
  await page.evaluate(() => {
    const game = window.__ttfm
    if (!game) throw new Error('เกมยังไม่เริ่ม')
    game.applyEffects([
      { giveItem: 'letter_yui' },
      { giveItem: 'timetable_note' },
      { giveItem: 'phone_call_voice' },
      { setFlag: 'visited.station_front' },
      { setFlag: 'phone_checked' },
    ])
    // ไขตู้ล็อกเกอร์ : ได้รูปถ่าย ภารกิจ Prologue จบ และบทสนทนาเปิดตู้เริ่มเอง
    game.solvePuzzle('station_locker')
  })
  await readLines(page, [
    'dialogue.prologue.locker_opened.n1',
    'dialogue.prologue.locker_opened.n2',
    'dialogue.prologue.locker_opened.n3',
  ])
  await expectNoDialogue(page)

  await page.evaluate(() => {
    window.__ttfm?.applyEffects([{ setFlag: 'chapter1.started' }, { startQuest: 'ch1_empty_town' }])
    window.__ttfm?.travel({ mapId: 'town_street', spawnId: 'from_station' })
  })
  await waitForMap(page, 'town_street')
  return errors
}

// เริ่มเกมใหม่แล้วข้ามไปยังจุดที่ต้องการทดสอบ : ทำ Effect เพื่อตั้งสถานะ แล้วย้ายไปแผนที่ที่กำหนด
// (ใช้ช่องทางสำหรับ Test เนื้อเรื่องก่อนหน้าถูกตรวจใน Unit Test ที่เล่นทั้งเกม)
export async function startAt(
  page: Page,
  effects: Effect[],
  position: WorldPosition,
): Promise<string[]> {
  const errors = await openGame(page)
  await page.evaluate(
    ({ effects, position }) => {
      window.__ttfm?.applyEffects(effects)
      window.__ttfm?.travel(position)
    },
    { effects, position },
  )
  await waitForMap(page, position.mapId)
  return errors
}

// รอจนผู้เล่นอยู่ใกล้ตำแหน่งที่กำหนดและไม่ได้อยู่ระหว่างเปลี่ยนแผนที่
export async function waitForPlayerAt(page: Page, x: number, y: number, tolerance = 6): Promise<void> {
  await page.waitForFunction(
    ({ x, y, tolerance }) => {
      const state = window.__ttfm?.getState()
      if (!state || state.transitioning) return false
      return Math.abs(state.x - x) <= tolerance && Math.abs(state.y - y) <= tolerance
    },
    { x, y, tolerance },
  )
}

// ---------- เล่นเนื้อเรื่องผ่านหน้าจอจริงแบบเร็ว (ไม่เดิน) ----------

// อ่านบทสนทนาที่เปิดอยู่จนจบด้วยการคลิก ; picks คือ Key ของตัวเลือกที่จะเลือกตามลำดับที่เจอ
export async function driveDialogue(page: Page, picks: string[] = []): Promise<void> {
  const remaining = [...picks]
  await expect(page.getByTestId('dialogue-box')).toBeVisible()

  for (let step = 0; step < 300; step++) {
    const state = await page.evaluate(() => {
      const box = document.querySelector('[data-testid="dialogue-box"]')
      if (!box) return null
      return {
        revealed: box.getAttribute('data-revealed') === 'true',
        choices: box.querySelectorAll('[data-testid="dialogue-choice"]').length,
      }
    })
    if (!state) break

    if (state.revealed && state.choices > 0) {
      const key = remaining.shift()
      if (!key) throw new Error('บทสนทนามีตัวเลือก แต่ Test ไม่ได้ระบุว่าจะเลือกข้อไหน')
      await page.getByTestId('dialogue-choice').filter({ hasText: th[key] }).click()
    } else {
      // คลิกที่ข้อความ : ยังพิมพ์ไม่ครบ = แสดงให้ครบ, ครบแล้ว = ไปบรรทัดถัดไป
      // (ไม่คลิกกลางกล่อง เพราะถ้าตัวเลือกโผล่ขึ้นมาพอดีจะไปโดนตัวเลือก)
      await page.getByTestId('dialogue-text').click({ timeout: 2000 }).catch(() => {})
    }
  }

  await expectNoDialogue(page)
  expect(remaining, 'ตัวเลือกที่ระบุต้องถูกใช้ครบ').toEqual([])
}

// เริ่มบทสนทนาเหมือนผู้เล่นกดตรวจสอบวัตถุนั้น แล้วอ่านจนจบ
export async function converse(page: Page, conversationId: string, picks: string[] = []): Promise<void> {
  await page.evaluate((id) => window.__ttfm?.applyEffects([{ startDialogue: id }]), conversationId)
  await driveDialogue(page, picks)
}

// ย้ายไปแผนที่อื่นเหมือนเดินผ่านทางออก
export async function travelTo(page: Page, mapId: string, spawnId: string): Promise<void> {
  await page.evaluate((position) => window.__ttfm?.travel(position), { mapId, spawnId })
  await waitForMap(page, mapId)
}

// ไขปริศนาเรียงลำดับด้วยปุ่มเลื่อนขึ้น : moves คือ [id ของแผ่น, จำนวนครั้งที่เลื่อนขึ้น]
export async function solveSequence(page: Page, moves: [string, number][]): Promise<void> {
  await expect(page.getByTestId('puzzle-panel')).toBeVisible()
  for (const [itemId, times] of moves) {
    const item = page.locator(`[data-testid="puzzle-sequence-item"][data-item="${itemId}"]`)
    for (let i = 0; i < times; i++) await item.getByTestId('puzzle-sequence-up').click()
  }
  await page.getByTestId('puzzle-submit').click()
  await expect(page.getByTestId('puzzle-panel')).toHaveCount(0)
}

// ผ่านฉากจบ Chapter แล้วผ่านฉากเปิดของ Chapter ถัดไป
export async function nextChapter(page: Page, endCard: string, titleCard: string): Promise<void> {
  await expect(page.locator(`[data-testid="chapter-card"][data-card="${endCard}"]`)).toBeVisible()
  await page.getByTestId('card-explore').click()
  await dismissCard(page, titleCard)
}

export async function getAudio(page: Page) {
  const audio = await page.evaluate(() => window.__ttfm?.audio() ?? null)
  if (!audio) throw new Error('เกมยังไม่เริ่ม')
  return audio
}

export async function waitForMap(page: Page, mapId: string): Promise<void> {
  await page.waitForFunction((id) => {
    const state = window.__ttfm?.getState()
    return state?.mapId === id && !state.transitioning
  }, mapId)
}

async function waitForPosition(page: Page, check: PositionCheck): Promise<void> {
  await page.waitForFunction(({ axis, op, value }) => {
    const state = window.__ttfm?.getState()
    if (!state || state.transitioning) return false
    return op === '<=' ? state[axis] <= value : state[axis] >= value
  }, check)
}

const ARROW_KEY: Record<Direction, string> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
}

// กดปุ่มค้างจนผู้เล่นถึงตำแหน่งที่กำหนด
export async function holdKeyUntil(page: Page, key: string, check: PositionCheck): Promise<void> {
  await page.keyboard.down(key)
  try {
    await waitForPosition(page, check)
  } finally {
    await page.keyboard.up(key)
  }
}

// กดปุ่มค้างจนมีบทสนทนาเปิดขึ้น (เช่น เดินเข้าพื้นที่ทางออกที่ยังผ่านไม่ได้)
export async function holdKeyUntilDialogue(page: Page, key: string): Promise<void> {
  await page.keyboard.down(key)
  try {
    await expect(page.getByTestId('dialogue-box')).toBeVisible()
  } finally {
    await page.keyboard.up(key)
  }
}

export async function holdKeyUntilMap(page: Page, key: string, mapId: string): Promise<void> {
  await page.keyboard.down(key)
  try {
    await waitForMap(page, mapId)
  } finally {
    await page.keyboard.up(key)
  }
}

export const keyboardMover =
  (page: Page): Mover =>
  (direction, check) =>
    holdKeyUntil(page, ARROW_KEY[direction], check)

const JOYSTICK_VECTOR: Record<Direction, { dx: number; dy: number }> = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
}

// ดันจอยบนจอค้างไว้จนผู้เล่นถึงตำแหน่งที่กำหนด
export const joystickMover =
  (page: Page): Mover =>
  async (direction, check) => {
    const box = await page.getByTestId('touch-joystick').boundingBox()
    if (!box) throw new Error('ไม่พบจอยบนจอ')
    const centerX = box.x + box.width / 2
    const centerY = box.y + box.height / 2
    const { dx, dy } = JOYSTICK_VECTOR[direction]

    await page.mouse.move(centerX, centerY)
    await page.mouse.down()
    await page.mouse.move(centerX + dx * 60, centerY + dy * 60, { steps: 4 })
    try {
      await waitForPosition(page, check)
    } finally {
      await page.mouse.up()
    }
  }

// พาผู้เล่นไปที่ตำแหน่ง target บนแกนที่กำหนด
// เครื่องที่โหลดหนักอาจสั่งหยุดช้าจนเดินเลย จึงตรวจแล้วเดินย้อนกลับจนอยู่ในระยะ tolerance
export async function moveTo(
  page: Page,
  mover: Mover,
  axis: Axis,
  target: number,
  tolerance = 5,
): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.waitForTimeout(120)
    const position = (await getState(page))[axis]
    if (Math.abs(position - target) <= tolerance) return

    const forward = position < target
    const direction: Direction =
      axis === 'x' ? (forward ? 'right' : 'left') : forward ? 'down' : 'up'
    await mover(direction, { axis, op: forward ? '>=' : '<=', value: target })
  }
  throw new Error(`พาผู้เล่นไปที่ ${axis} = ${target} ไม่สำเร็จ`)
}

// รอจนข้อความบรรทัดปัจจุบันพิมพ์ครบ แล้วตรวจว่าตรงกับที่คาด
export async function expectLine(page: Page, text: string, speaker?: string): Promise<void> {
  const box = page.getByTestId('dialogue-box')
  await expect(box).toHaveAttribute('data-revealed', 'true')
  await expect(page.getByTestId('dialogue-text')).toHaveText(text)
  if (speaker) {
    await expect(page.getByTestId('dialogue-speaker')).toHaveText(speaker)
  } else {
    await expect(page.getByTestId('dialogue-speaker')).toHaveCount(0)
  }
}

// อ่านบทสนทนาตามลำดับ Key ที่กำหนดจนจบ (บรรทัดแรกต้องเปิดอยู่แล้ว)
export async function readLines(page: Page, keys: string[]): Promise<void> {
  for (const key of keys) {
    await expect(page.getByTestId('dialogue-box')).toHaveAttribute('data-revealed', 'true')
    await expect(page.getByTestId('dialogue-text')).toHaveText(th[key])
    await page.keyboard.press('e')
  }
}

export async function expectNoDialogue(page: Page): Promise<void> {
  await expect(page.getByTestId('dialogue-box')).toHaveCount(0)
}

// ชานชาลา : ผนังอาคารกั้นไว้ที่ y = 220 วัตถุบนผนังตรวจสอบได้เมื่อยืนชิดผนังแล้วหันลง
// ถอยมากลางชานชาลาก่อนเดินแนวนอน จะได้ไม่เดินเบียดม้านั่ง
async function walkToPlatformWall(page: Page, x: number, mover: Mover): Promise<void> {
  await moveTo(page, mover, 'y', 190, 25)
  await moveTo(page, mover, 'x', x)
  await mover('down', { axis: 'y', op: '>=', value: 219 })
}

export const walkToNoticeBoard = (page: Page, mover = keyboardMover(page)) =>
  walkToPlatformWall(page, 296, mover)

export const walkToTimetable = (page: Page, mover = keyboardMover(page)) =>
  walkToPlatformWall(page, 424, mover)

export const walkToLocker = (page: Page, mover = keyboardMover(page)) =>
  walkToPlatformWall(page, 496, mover)

// ชานชาลา : เดินไปยืนใต้ม้านั่งตัวซ้าย หันขึ้นเข้าหาม้านั่ง (ม้านั่งกั้นไว้ที่ y = 148)
export async function walkToBench(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 170)
  await moveTo(page, mover, 'x', 144, 8)
  await mover('up', { axis: 'y', op: '<=', value: 149 })
}

// ชานชาลา : เดินไปยืนหน้าประตูทางออก (ช่องประตูกว้าง x = 341 ถึง 363)
export async function leavePlatform(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 200, 8)
  await moveTo(page, mover, 'x', 352, 6)
  await holdKeyUntilMap(page, 'ArrowDown', 'station_front')
}

// หน้าสถานี : เดินจากประตูไปยืนทางขวาของตู้โทรศัพท์ หันซ้ายเข้าหาตู้ (ตู้กั้นไว้ที่ x = 117)
export async function walkToTelephone(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 73, 4)
  await mover('left', { axis: 'x', op: '<=', value: 118 })
}

// กดปุ่มเดินค้างจนผู้เล่นเปลี่ยนไปอยู่อีกแผนที่
export const walkToMap = (page: Page, direction: Direction, mapId: string) =>
  holdKeyUntilMap(page, ARROW_KEY[direction], mapId)

// ---------- เส้นทางใน Chapter 1 (พิกัดเป็นพิกเซลของแผนที่) ----------

// ถนนร้านค้า : ถนนอยู่ที่ y = 136 เดินแนวนอนบนถนนไม่ชนอะไร
export async function streetToShopWindow(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 136, 6)
  await moveTo(page, mover, 'x', 192)
  await mover('up', { axis: 'y', op: '<=', value: 69 })
}

// จากหน้าตู้กระจก ไปยืนทางซ้ายของเจ้าของร้าน (ตัวเขากั้นไว้ที่ x = 238)
export async function shopWindowToShopkeeper(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 88, 3)
  await mover('right', { axis: 'x', op: '>=', value: 237 })
}

export async function streetToResidential(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 136, 6)
  await walkToMap(page, 'right', 'town_residential')
}

// ซอยไปวัดอยู่ระหว่างร้าน กว้าง x = 480 ถึง 512
export async function streetToTemple(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 136, 6)
  await moveTo(page, mover, 'x', 496, 4)
  await walkToMap(page, 'up', 'town_temple')
}

// ย่านบ้านพัก : ผนังบ้านกั้นไว้ที่ y = 52
export async function residentialToHouseDoor(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'x', 328)
  await mover('up', { axis: 'y', op: '<=', value: 53 })
}

export async function houseDoorToNameplate(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'x', 360, 4)
}

// ไปยืนทางซ้ายของเพื่อนบ้าน (ตัวเธอกั้นไว้ที่ x = 430)
export async function nameplateToNeighbor(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 72, 3)
  await mover('right', { axis: 'x', op: '>=', value: 429 })
}

export async function residentialToStreet(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 120, 6)
  await walkToMap(page, 'left', 'town_street')
}

// วัด : เข้าจากทิศใต้ที่ x = 288 ; ไปยืนทางซ้ายของหลวงพ่อ (ตัวท่านกั้นไว้ที่ x = 382)
export async function templeToPriest(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 280, 3)
  await mover('right', { axis: 'x', op: '>=', value: 381 })
}

// ไปยืนทางซ้ายของป้ายปฏิทิน (ป้ายกั้นไว้ที่ x = 411)
export async function priestToCalendarSign(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 232, 3)
  await mover('right', { axis: 'x', op: '>=', value: 410 })
}

// ทางเดินแนวนอนของลานวัดที่ y = 264 ไม่ชนป้ายปฏิทิน โคมหิน และหลวงพ่อ
const TEMPLE_LANE_Y = 264

// ไปยืนหน้ากล่องสมุดผู้เสียชีวิต (ผนังโถงกั้นไว้ที่ y = 212)
export async function templeToRegisterBox(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', TEMPLE_LANE_Y, 3)
  await moveTo(page, mover, 'x', 288)
  await mover('up', { axis: 'y', op: '<=', value: 213 })
}

// ประตูสุสานอยู่ที่ x = 496 ถึง 528 ; ถ้ายังคล้องโซ่จะถูกกั้นไว้ที่ y = 132
export async function registerBoxToCemeteryGate(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', TEMPLE_LANE_Y, 3)
  await moveTo(page, mover, 'x', 512, 4)
  await mover('up', { axis: 'y', op: '<=', value: 133 })
}

// ผ่านประตูสุสานที่เปิดแล้ว ไปยืนหน้าหลุมศพหลักแรกของแถวหลัง (หินกั้นไว้ที่ y = 68)
export async function cemeteryGateToGrave(page: Page, mover = keyboardMover(page)): Promise<void> {
  await moveTo(page, mover, 'y', 72, 3)
  await moveTo(page, mover, 'x', 72, 4)
  await mover('up', { axis: 'y', op: '<=', value: 69 })
}

// เปิดหน้าต่างจากปุ่มบน HUD แล้วรอจนแสดง
export async function openPanel(
  page: Page,
  panel: 'inventory' | 'journal' | 'board' | 'menu',
): Promise<void> {
  await page.getByTestId(`hud-${panel}`).click()
  await expect(page.getByTestId(`${panel}-panel`)).toBeVisible()
}

export async function closePanel(page: Page): Promise<void> {
  await page.getByTestId('panel-close').click()
  await expect(page.getByTestId('panel-close')).toHaveCount(0)
}

// ใส่รหัสปริศนาด้วยปุ่มบนจอ แล้วกดยืนยัน
export async function enterCode(page: Page, code: string): Promise<void> {
  for (const digit of code) await page.getByTestId(`puzzle-key-${digit}`).click()
  await page.getByTestId('puzzle-submit').click()
}
