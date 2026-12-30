import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { Effect } from '../../src/engine/state/types'
import { closePanel, dismissCard, openPanel, openTitle, travelTo, waitForMap } from '../e2e/helpers'

// ถ่ายทุกหน้าจอของเกมเก็บเป็นภาพ ให้คนเปิดดูด้วยตา ; ไฟล์นี้ไม่ได้ตัดสินว่าหน้าจอถูกหรือผิด
// เพิ่มหน้าจอใหม่ในเกมเมื่อไร ให้เพิ่มการถ่ายที่นี่ด้วย

const SIZES = [
  { name: 'desktop-full', viewport: { width: 1920, height: 1080 }, touch: false },
  { name: 'desktop', viewport: { width: 1280, height: 720 }, touch: false },
  { name: 'phone-wide', viewport: { width: 844, height: 390 }, touch: true },
  { name: 'phone-tall', viewport: { width: 390, height: 844 }, touch: true },
]

// แผนที่ทุกแห่งกับจุดเกิดที่ใช้ถ่าย
const MAPS: [string, string][] = [
  ['station_front', 'from_platform'],
  ['town_street', 'from_station'],
  ['town_residential', 'from_street'],
  ['town_temple', 'from_street'],
  ['house_interior', 'entrance'],
  ['memory_house', 'entrance'],
  ['old_shrine', 'from_town'],
  ['memory_school', 'start'],
  ['other_side', 'center'],
  ['other_core', 'start'],
  ['underground', 'start'],
  ['memory_night', 'start'],
]

const apply = (page: Page, effects: Effect[]) =>
  page.evaluate((list) => window.__ttfm?.applyEffects(list), effects)

// กดผ่านบทสนทนาจนจบ เลือกตัวเลือกแรกเสมอ
async function finishDialogue(page: Page) {
  for (let step = 0; step < 80; step++) {
    if ((await page.getByTestId('dialogue-box').count()) === 0) return
    const choice = page.getByTestId('dialogue-choice').first()
    if ((await choice.count()) > 0) await choice.click()
    else await page.getByTestId('dialogue-box').click()
    await page.waitForTimeout(120)
  }
  await expect(page.getByTestId('dialogue-box')).toHaveCount(0)
}

const card = (page: Page, id: string) => page.locator(`[data-testid="chapter-card"][data-card="${id}"]`)

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({
      viewport: size.viewport,
      hasTouch: size.touch,
      isMobile: size.touch,
      deviceScaleFactor: size.touch ? 2 : 1,
    })

    test('ถ่ายทุกหน้าจอ', async ({ page }) => {
      const folder = `look/${size.name}`
      mkdirSync(folder, { recursive: true })
      // ภาพที่ไม่มีไฟล์หรือ Error ของหน้าเว็บ ต้องทำให้การถ่ายล้ม ไม่ใช่ได้ภาพผิดๆ ที่ดูเหมือนปกติ
      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console: ${message.text()}`)
      })
      page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))
      page.on('response', (response) => {
        const type = response.headers()['content-type'] ?? ''
        const isFile = /\.(png|webp|jpe?g|json|tmj|ogg|mp3|m4a|woff2?)(\?|$)/.test(response.url())
        // เซิร์ฟเวอร์ตอนพัฒนาตอบหน้า HTML แทนไฟล์ที่ไม่มี จึงต้องดูชนิดของสิ่งที่ตอบด้วย
        if (response.status() >= 400 || (isFile && type.includes('text/html'))) {
          problems.push(`${response.status()} ${type} ${response.url()}`)
        }
      })

      let count = 0
      const shot = async (name: string) => {
        count += 1
        const broken = await page.evaluate(() =>
          [...document.images].filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.src),
        )
        problems.push(...broken.map((src) => `broken image: ${src}`))
        await page.screenshot({ path: `${folder}/${String(count).padStart(2, '0')}-${name}.png` })
      }

      const errors = await openTitle(page)
      await page.waitForTimeout(400)
      await shot('title')
      await page.getByTestId('title-settings').click()
      await shot('title-settings')
      await page.getByTestId('title-back').click()

      await page.getByTestId('title-new-game').click()
      await expect(page.getByTestId('chapter-card')).toBeVisible()
      await page.waitForTimeout(400)
      await shot('card-prologue')
      await dismissCard(page, 'prologue_title')
      await waitForMap(page, 'station_platform')
      await page.waitForTimeout(900)
      await shot('play-first-seconds')
      await page.waitForTimeout(4500)
      await shot('play-station-platform')

      await apply(page, [{ startDialogue: 'station_notice_board' }])
      // รอให้ข้อความพิมพ์ครบบรรทัดก่อนถ่าย จะได้เห็นการตัดบรรทัดจริง
      await expect(page.getByTestId('dialogue-box')).toHaveAttribute('data-revealed', 'true')
      await shot('dialogue')
      await finishDialogue(page)

      await apply(page, [{ startDialogue: 'public_telephone' }])
      await expect(page.getByTestId('dialogue-box')).toBeVisible()
      for (let step = 0; step < 30; step++) {
        if ((await page.getByTestId('dialogue-choice').count()) > 0) break
        await page.getByTestId('dialogue-box').click()
        await page.waitForTimeout(120)
      }
      await expect(page.getByTestId('dialogue-choice').first()).toBeVisible()
      await shot('dialogue-choices')
      await finishDialogue(page)
      await page.waitForTimeout(300)

      for (const panel of ['inventory', 'journal', 'board', 'menu'] as const) {
        await openPanel(page, panel)
        await page.waitForTimeout(300)
        await shot(`panel-${panel}`)
        await closePanel(page)
      }

      await apply(page, [{ openPuzzle: 'station_locker' }])
      await expect(page.getByTestId('puzzle-panel')).toBeVisible()
      await shot('puzzle-code')
      await page.getByTestId('panel-close').click()

      for (const [mapId, spawnId] of MAPS) {
        await travelTo(page, mapId, spawnId)
        await page.waitForTimeout(4500)
        await shot(`map-${mapId}`)
      }

      await apply(page, [{ showCard: 'ch1_end' }])
      await expect(card(page, 'ch1_end')).toBeVisible()
      await page.waitForTimeout(400)
      await shot('card-chapter-end')
      await apply(page, [{ showCard: 'end_loop' }])
      await expect(card(page, 'end_loop')).toBeVisible()
      await page.waitForTimeout(600)
      await shot('card-ending')

      expect(errors, 'Error ของหน้าเว็บ').toEqual([])
      expect(problems, 'ไฟล์ที่โหลดไม่ได้หรือ Error ใน Console').toEqual([])
    })
  })
}
