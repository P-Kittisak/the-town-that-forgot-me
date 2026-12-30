// รวมภาพหน้าจอในโฟลเดอร์ look/ เป็นหน้าเดียวต่อขนาดจอ (look/index.html และ look/sheet-<ขนาดจอ>.png)
// แผ่นรวมเป็นภาพย่อ ใช้เป็นสารบัญเท่านั้น : งานภาพต้องเปิดไฟล์จริงขนาดเต็มใน look/<ขนาดจอ>/
// ใช้หลัง `playwright test -c playwright.look.config.ts` ; คำสั่งรวม : npm run look
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const root = resolve('look')
const sizes = readdirSync(root).filter((name) => statSync(join(root, name)).isDirectory())
if (sizes.length === 0) throw new Error('ยังไม่มีภาพใน look/ ให้ถ่ายก่อน')

const page = (size, files) => `<!doctype html><meta charset="utf-8"><title>${size}</title>
<style>
  body { margin: 0; padding: 16px; background: #15161c; color: #e6e6e6; font: 14px system-ui, sans-serif; }
  h1 { font-size: 18px; margin: 0 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(${size === 'phone-tall' ? 6 : 3}, 1fr); gap: 12px; }
  figure { margin: 0; }
  img { display: block; width: 100%; border: 1px solid #3a3c46; }
  figcaption { padding: 4px 0 0; color: #a9abb5; }
</style>
<h1>${size} : ${files.length} หน้าจอ</h1>
<div class="grid">${files.map((file) => `<figure><a href="${size}/${file}"><img src="${size}/${file}"></a><figcaption>${file}</figcaption></figure>`).join('')}</div>`

const browser = await chromium.launch()
const links = []
for (const size of sizes) {
  const files = readdirSync(join(root, size)).filter((name) => name.endsWith('.png')).sort()
  const html = join(root, `sheet-${size}.html`)
  writeFileSync(html, page(size, files))
  const tab = await browser.newPage({ viewport: { width: 1500, height: 900 } })
  await tab.goto(pathToFileURL(html).href)
  await tab.screenshot({ path: join(root, `sheet-${size}.png`), fullPage: true })
  await tab.close()
  links.push(`<li><a href="sheet-${size}.html">${size}</a> (${files.length} หน้าจอ)</li>`)
  console.log(`${size}: ${files.length} หน้าจอ > look/sheet-${size}.png`)
}
await browser.close()
writeFileSync(join(root, 'index.html'), `<!doctype html><meta charset="utf-8"><title>ภาพทุกหน้าจอ</title><ul>${links.join('')}</ul>`)
