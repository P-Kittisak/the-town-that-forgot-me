// เสิร์ฟโฟลเดอร์ dist แบบไฟล์นิ่ง ภายใต้ Path ย่อยที่กำหนด เพื่อทดสอบฉบับ Production
// เหมือนตอนวางบนเว็บจริงที่ไม่ได้อยู่ที่ราก
//
//   node tools/serve-dist.mjs [port] [path ย่อย]      ค่าเริ่มต้น : 4173 /games/town/

import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const port = Number(process.argv[2] ?? 4173)
const base = process.argv[3] ?? '/games/town/'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.tmj': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error('ไม่พบ dist/index.html ให้รัน npm run build ก่อน')
  process.exit(1)
}

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  if (!path.startsWith(base)) {
    response.writeHead(404).end('not found')
    return
  }

  const relative = path.slice(base.length) || 'index.html'
  const file = normalize(join(dist, relative))
  // กันการขอไฟล์นอกโฟลเดอร์ dist
  if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end('not found')
    return
  }

  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
}).listen(port, () => {
  console.log(`เสิร์ฟ dist ที่ http://localhost:${port}${base}`)
})
