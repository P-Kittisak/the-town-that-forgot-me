import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// ตรวจฉบับ Production ก่อน Deploy : ฉบับนี้ไม่มีช่องทางสำหรับ Test จึงตรวจผ่านหน้าจออย่างเดียว

const th = JSON.parse(readFileSync('public/data/localization/th.json', 'utf8')) as Record<string, string>

type Watch = { errors: string[]; failed: string[]; loaded: string[] }

// เฝ้าดูข้อผิดพลาดของหน้าเว็บ และทุกไฟล์ที่หน้าเว็บขอ
function watch(page: Page): Watch {
  const result: Watch = { errors: [], failed: [], loaded: [] }
  page.on('pageerror', (error) => result.errors.push(error.message))
  page.on('console', (message) => {
    // Firefox แจ้งข้อความนี้เองเมื่อหน้าเว็บถูกโหลดใหม่ระหว่างที่ยังมีงานค้าง ไม่ใช่ข้อผิดพลาดของเกม
    if (message.type() === 'error' && !message.text().includes('Navigated away from page')) {
      result.errors.push(message.text())
    }
  })
  page.on('requestfailed', (request) => result.failed.push(`${request.url()} : ${request.failure()?.errorText}`))
  page.on('response', (response) => {
    // นับเฉพาะไฟล์ที่ขอจากเซิร์ฟเวอร์ ; ตัวเกมโหลดภาพผ่าน URL ภายในของ Browser (blob:) ซึ่งไม่ใช่การขอไฟล์
    if (!response.url().startsWith('http')) return
    if (response.status() >= 400) result.failed.push(`${response.url()} : ${response.status()}`)
    else result.loaded.push(new URL(response.url()).pathname)
  })
  return result
}

// เครื่องหมายบันทึกบนจอขึ้นแค่ชั่วครู่ จึงรอจากตัวนับที่ HUD เก็บไว้
async function waitForAutosave(page: Page) {
  await expect
    .poll(async () => Number(await page.getByTestId('hud').getAttribute('data-autosaves')))
    .toBeGreaterThanOrEqual(1)
}

async function startNewGame(page: Page) {
  await page.goto('./')
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await page.getByTestId('title-new-game').click()
  const card = page.getByTestId('chapter-card')
  await expect(card).toBeVisible()
  await card.click()
  await expect(card).toHaveCount(0)
  await expect(page.locator('#game-container canvas')).toHaveCount(1)
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.prologue_arrival.title'])
}

test('เปิดเกมจาก Path ย่อย : ทุกไฟล์โหลดได้ ไม่มี error และไม่มีช่องทางสำหรับ Test หลุดมา', async ({ page }) => {
  const seen = watch(page)
  await startNewGame(page)

  // รอให้ฉากแรกโหลดภาพและแผนที่ครบ แล้วบันทึกอัตโนมัติ
  await waitForAutosave(page)

  expect(await page.evaluate(() => '__ttfm' in window)).toBe(false)
  expect(seen.errors).toEqual([])
  expect(seen.failed).toEqual([])

  // ทุกไฟล์ถูกขอภายใต้ Path ย่อยเดียวกับหน้าเกม ไม่มีไฟล์ไหนขอจากรากของเว็บ
  expect(seen.loaded.length).toBeGreaterThan(25)
  expect(seen.loaded.filter((path) => !path.startsWith('/games/town/'))).toEqual([])
  for (const expectedFile of [
    'data/game.json',
    'data/localization/th.json',
    'data/dialogues/chapter8.json',
    'assets/maps/station_platform.tmj',
    'assets/maps/memory_night.tmj',
    'assets/tilesets/placeholder-tiles.png',
    'assets/characters/ren-placeholder.png',
  ]) {
    expect(seen.loaded, expectedFile).toContain(`/games/town/${expectedFile}`)
  }
})

test('หน้าเมนูหลักขึ้นได้โดยยังไม่ต้องโหลดตัวเกม', async ({ page }) => {
  const scripts: string[] = []
  page.on('response', (response) => {
    if (response.url().endsWith('.js')) scripts.push(new URL(response.url()).pathname)
  })

  // ถ่วงไฟล์ตัวเกมไว้ : หน้าเมนูหลักต้องขึ้นและกดได้โดยไม่รอ
  let releaseGame = () => {}
  const gameHeld = new Promise<void>((resolve) => (releaseGame = resolve))
  await page.route('**/createGame-*.js', async (route) => {
    await gameHeld
    await route.continue()
  })

  await page.goto('./')
  await expect(page.getByTestId('title-screen')).toBeVisible()
  await expect(page.getByTestId('title-new-game')).toBeEnabled()
  expect(scripts.some((path) => path.includes('createGame'))).toBe(false)

  // กดเริ่มได้ทันที : ฉากเปิดขึ้นก่อน ตัวเกมตามมาเมื่อโหลดเสร็จ
  await page.getByTestId('title-new-game').click()
  await expect(page.getByTestId('chapter-card')).toBeVisible()
  await expect(page.locator('#game-container canvas')).toHaveCount(0)
  releaseGame()
  await expect(page.locator('#game-container canvas')).toHaveCount(1)
})

test('Save อยู่ข้ามการปิดเปิดหน้าเว็บ และเล่นต่อได้', async ({ page }) => {
  const seen = watch(page)
  await startNewGame(page)
  await waitForAutosave(page)

  await page.reload()
  await expect(page.getByTestId('title-continue')).toBeVisible()
  await page.getByTestId('title-continue').click()
  await expect(page.locator('#game-container canvas')).toHaveCount(1)
  await expect(page.getByTestId('quest-tracker')).toContainText(th['quest.prologue_arrival.title'])
  expect(seen.errors).toEqual([])
})

test('ข้อมูลหน้าเว็บและไฟล์สำหรับติดตั้งเป็นแอปถูกต้อง', async ({ page, request }) => {
  await page.goto('./')
  await expect(page).toHaveTitle('The Town That Forgot Me')
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Mystery/)

  const manifestUrl = await page.locator('link[rel="manifest"]').evaluate((link: HTMLLinkElement) => link.href)
  const manifest = (await (await request.get(manifestUrl)).json()) as {
    name: string
    start_url: string
    icons: { src: string }[]
  }
  expect(manifest.name).toBe('The Town That Forgot Me')
  expect(manifest.start_url).toBe('.')
  for (const icon of manifest.icons) {
    const response = await request.get(new URL(icon.src, manifestUrl).href)
    expect(response.status(), icon.src).toBe(200)
    expect(response.headers()['content-type']).toBe('image/png')
  }
})
