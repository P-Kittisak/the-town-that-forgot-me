// สร้างภาพ Placeholder (Tileset, ตัวละคร, วัตถุ) และแผนที่ตั้งต้นของเกม
// ภาพทั้งหมดวาดด้วยโค้ดในไฟล์นี้ ไม่ได้นำมาจากที่อื่น ใช้แทนชั่วคราวจนกว่าจะมีภาพจริง
//
//   node tools/generate-placeholder-assets.mjs           สร้างภาพใหม่ทุกครั้ง แผนที่สร้างเฉพาะที่ยังไม่มี
//   node tools/generate-placeholder-assets.mjs --force   เขียนทับแผนที่ด้วย (งานที่แก้ใน Tiled จะหาย)

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const force = process.argv.includes('--force')

// ---------- PNG ----------

function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0)
  return Buffer.concat([head, data, crc])
}

function encodePng(pixmap) {
  const { width, height, data } = pixmap
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0
    Buffer.from(data.buffer, y * width * 4, width * 4).copy(raw, rowStart + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

class Pixmap {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.data = new Uint8Array(width * height * 4)
  }

  set(x, y, hex) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    const i = (y * this.width + x) * 4
    this.data[i] = parseInt(hex.slice(1, 3), 16)
    this.data[i + 1] = parseInt(hex.slice(3, 5), 16)
    this.data[i + 2] = parseInt(hex.slice(5, 7), 16)
    this.data[i + 3] = 255
  }

  rect(x, y, w, h, hex) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, hex)
  }
}

// ตัวสุ่มที่ให้ผลเดิมทุกครั้ง ภาพจะได้ไม่เปลี่ยนเมื่อรันซ้ำ
function mulberry32(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------- Tileset ----------

const TILE = 16
const TILESET_COLUMNS = 8
const TILESET_ROWS = 6

const TILE_ID = {
  concrete: 0,
  tactile: 1,
  track: 2,
  wall: 3,
  roof: 4,
  grass: 5,
  road: 6,
  fence: 7,
  bench: 8,
  board: 9,
  phone: 10,
  lamp: 11,
  doorFloor: 12,
  locker: 13,
  tree: 14,
  houseWall: 16,
  tileRoof: 17,
  houseDoor: 18,
  window: 19,
  awning: 20,
  shopWindow: 21,
  gravestone: 22,
  gravel: 23,
  stoneLantern: 24,
  templeWall: 25,
  registerBox: 26,
  signboard: 27,
  nameplate: 28,
  hedge: 29,
  vending: 30,
  renGrave: 31,
  tatami: 32,
  woodFloor: 33,
  shoji: 34,
  lowTable: 35,
  drawer: 36,
  photoFrame: 37,
  shoeRack: 38,
  futon: 39,
  torii: 40,
  shrineWall: 41,
  offeringBox: 42,
  desk: 43,
  blackboard: 44,
  metalFloor: 45,
  console: 46,
  metalWall: 47,
}

// Tile ที่เดินผ่านได้ ; ที่เหลือทั้งหมดเป็นสิ่งกีดขวาง
const WALKABLE_TILES = [
  TILE_ID.concrete,
  TILE_ID.tactile,
  TILE_ID.grass,
  TILE_ID.road,
  TILE_ID.doorFloor,
  TILE_ID.gravel,
  TILE_ID.tatami,
  TILE_ID.woodFloor,
  TILE_ID.metalFloor,
]
const SOLID_TILES = Object.values(TILE_ID).filter((id) => !WALKABLE_TILES.includes(id))

function speckle(pm, ox, oy, base, specks, seed, density = 0.12) {
  const random = mulberry32(seed)
  pm.rect(ox, oy, TILE, TILE, base)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (random() < density) pm.set(ox + x, oy + y, specks[Math.floor(random() * specks.length)])
    }
  }
}

const drawConcrete = (pm, ox, oy) => speckle(pm, ox, oy, '#3a3f4b', ['#444a57', '#333843'], 11)
const drawGrass = (pm, ox, oy) => speckle(pm, ox, oy, '#18251f', ['#20322a', '#132019'], 23, 0.18)
const drawGravel = (pm, ox, oy) => speckle(pm, ox, oy, '#4a4741', ['#57534b', '#3d3a35'], 71, 0.3)
const drawWallBase = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#4a4038')
  for (const x of [3, 7, 11, 15]) pm.rect(ox + x, oy, 1, TILE, '#3b322c')
  pm.rect(ox, oy, TILE, 1, '#5a4e44')
}
const drawHouseWall = (pm, ox, oy) => {
  speckle(pm, ox, oy, '#6f6a5d', ['#777264', '#676255'], 83, 0.1)
  pm.rect(ox, oy + 13, TILE, 3, '#3f3a33')
  pm.rect(ox, oy, TILE, 1, '#857f70')
}
const drawTempleWall = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#c9c2ad')
  pm.rect(ox, oy, TILE, 2, '#3b2a22')
  pm.rect(ox, oy + 13, TILE, 3, '#3b2a22')
  pm.rect(ox, oy, 2, TILE, '#3b2a22')
  pm.rect(ox + 7, oy + 2, 1, 11, '#a39c88')
}
const drawStone = (pm, ox, oy, body, light) => {
  pm.rect(ox + 3, oy + 13, 10, 2, '#3a3833')
  pm.rect(ox + 4, oy + 3, 8, 10, body)
  pm.rect(ox + 5, oy + 2, 6, 1, body)
  pm.rect(ox + 4, oy + 3, 1, 10, light)
  for (const y of [5, 7, 9]) pm.rect(ox + 7, oy + y, 2, 1, '#2c2a26')
}

const tilePainters = {
  [TILE_ID.concrete]: drawConcrete,
  [TILE_ID.tactile]: (pm, ox, oy) => {
    drawConcrete(pm, ox, oy)
    pm.rect(ox, oy + 2, TILE, 5, '#a8912f')
    for (let x = 1; x < TILE; x += 3) pm.rect(ox + x, oy + 4, 1, 1, '#d6bf5a')
    pm.rect(ox, oy, TILE, 1, '#555b68')
  },
  [TILE_ID.track]: (pm, ox, oy) => {
    speckle(pm, ox, oy, '#1d1f26', ['#2a2d36', '#15161b'], 37, 0.25)
    for (const x of [2, 10]) pm.rect(ox + x, oy, 3, TILE, '#3b2f2a')
    for (const y of [4, 11]) {
      pm.rect(ox, oy + y, TILE, 1, '#7b8290')
      pm.rect(ox, oy + y + 1, TILE, 1, '#4d525d')
    }
  },
  [TILE_ID.wall]: drawWallBase,
  [TILE_ID.roof]: (pm, ox, oy) => speckle(pm, ox, oy, '#0c0d12', ['#101219'], 41, 0.08),
  [TILE_ID.grass]: drawGrass,
  [TILE_ID.road]: (pm, ox, oy) => speckle(pm, ox, oy, '#23252c', ['#2a2c34', '#1e2026'], 53, 0.1),
  [TILE_ID.fence]: (pm, ox, oy) => {
    drawGrass(pm, ox, oy)
    for (const x of [2, 7, 12]) pm.rect(ox + x, oy + 2, 2, 12, '#5b5148')
    pm.rect(ox, oy + 5, TILE, 1, '#6b6157')
    pm.rect(ox, oy + 10, TILE, 1, '#6b6157')
  },
  [TILE_ID.bench]: (pm, ox, oy) => {
    drawConcrete(pm, ox, oy)
    pm.rect(ox, oy + 4, TILE, 2, '#7a5539')
    pm.rect(ox, oy + 7, TILE, 4, '#6b4a32')
    pm.rect(ox, oy + 7, TILE, 1, '#85603f')
    for (const x of [2, 12]) pm.rect(ox + x, oy + 11, 2, 3, '#22242b')
  },
  [TILE_ID.board]: (pm, ox, oy) => {
    drawWallBase(pm, ox, oy)
    pm.rect(ox + 1, oy + 3, 14, 10, '#2c2520')
    pm.rect(ox + 2, oy + 4, 12, 8, '#3d5246')
    pm.rect(ox + 3, oy + 5, 4, 5, '#cfc8b4')
    pm.rect(ox + 8, oy + 5, 5, 3, '#bdb59e')
    pm.rect(ox + 9, oy + 9, 3, 2, '#cfc8b4')
    pm.set(ox + 5, oy + 5, '#b03a3a')
  },
  [TILE_ID.phone]: (pm, ox, oy) => {
    drawConcrete(pm, ox, oy)
    pm.rect(ox + 3, oy + 1, 10, 14, '#2d4c42')
    pm.rect(ox + 4, oy + 2, 8, 12, '#3f6b5c')
    pm.rect(ox + 5, oy + 3, 6, 3, '#9fc7c0')
    pm.rect(ox + 5, oy + 7, 2, 5, '#1b1d22')
    for (const y of [8, 10]) for (const x of [8, 10]) pm.set(ox + x, oy + y, '#d9d4c2')
  },
  [TILE_ID.lamp]: (pm, ox, oy) => {
    drawConcrete(pm, ox, oy)
    pm.rect(ox + 7, oy + 4, 2, 11, '#8a8f99')
    pm.rect(ox + 5, oy + 14, 6, 1, '#5d626c')
    pm.rect(ox + 5, oy + 1, 6, 3, '#f2e3a0')
    pm.rect(ox + 6, oy + 2, 4, 1, '#fff6cf')
    pm.rect(ox + 4, oy, 8, 1, '#5d626c')
  },
  [TILE_ID.doorFloor]: (pm, ox, oy) => {
    speckle(pm, ox, oy, '#2e323c', ['#353a45'], 61, 0.1)
    pm.rect(ox, oy, 1, TILE, '#4b505c')
    pm.rect(ox + TILE - 1, oy, 1, TILE, '#4b505c')
  },
  [TILE_ID.locker]: (pm, ox, oy) => {
    drawWallBase(pm, ox, oy)
    pm.rect(ox, oy + 1, TILE, 15, '#59616e')
    for (const x of [0, 8]) {
      pm.rect(ox + x, oy + 1, 8, 15, '#3d444f')
      pm.rect(ox + x + 1, oy + 2, 6, 6, '#6c7684')
      pm.rect(ox + x + 1, oy + 9, 6, 6, '#6c7684')
      pm.set(ox + x + 5, oy + 5, '#d6bf5a')
      pm.set(ox + x + 5, oy + 12, '#d6bf5a')
    }
  },
  [TILE_ID.tree]: (pm, ox, oy) => {
    drawGrass(pm, ox, oy)
    pm.rect(ox + 7, oy + 11, 2, 4, '#2c221b')
    pm.rect(ox + 3, oy + 2, 10, 9, '#0f1a15')
    pm.rect(ox + 2, oy + 4, 12, 5, '#0f1a15')
    pm.rect(ox + 5, oy + 1, 6, 1, '#0f1a15')
    pm.rect(ox + 4, oy + 3, 4, 3, '#16261e')
    pm.rect(ox + 9, oy + 6, 3, 2, '#16261e')
  },
  [TILE_ID.houseWall]: drawHouseWall,
  [TILE_ID.tileRoof]: (pm, ox, oy) => {
    pm.rect(ox, oy, TILE, TILE, '#252a36')
    for (let y = 3; y < TILE; y += 4) pm.rect(ox, oy + y, TILE, 1, '#171a22')
    for (let x = 2; x < TILE; x += 4) pm.rect(ox + x, oy, 1, TILE, '#2f3544')
  },
  [TILE_ID.houseDoor]: (pm, ox, oy) => {
    drawHouseWall(pm, ox, oy)
    pm.rect(ox + 2, oy + 1, 12, 15, '#2c2018')
    pm.rect(ox + 3, oy + 2, 5, 13, '#5a4130')
    pm.rect(ox + 8, oy + 2, 5, 13, '#4c3628')
    for (const y of [5, 9]) pm.rect(ox + 3, oy + y, 10, 1, '#2c2018')
    pm.set(ox + 9, oy + 8, '#c9b98a')
  },
  [TILE_ID.window]: (pm, ox, oy) => {
    drawHouseWall(pm, ox, oy)
    pm.rect(ox + 3, oy + 3, 10, 8, '#2c2018')
    pm.rect(ox + 4, oy + 4, 8, 6, '#141820')
    pm.rect(ox + 7, oy + 4, 1, 6, '#2c2018')
    pm.rect(ox + 4, oy + 6, 8, 1, '#2c2018')
  },
  [TILE_ID.awning]: (pm, ox, oy) => {
    pm.rect(ox, oy, TILE, TILE, '#252a36')
    pm.rect(ox, oy + 6, TILE, 8, '#7a2f2f')
    for (let x = 0; x < TILE; x += 4) pm.rect(ox + x, oy + 6, 2, 8, '#a89c84')
    pm.rect(ox, oy + 14, TILE, 2, '#141518')
  },
  [TILE_ID.shopWindow]: (pm, ox, oy) => {
    drawHouseWall(pm, ox, oy)
    pm.rect(ox + 1, oy + 2, 14, 11, '#2c2018')
    pm.rect(ox + 2, oy + 3, 12, 9, '#b9a875')
    pm.rect(ox + 4, oy + 4, 4, 6, '#3a3f4b')
    pm.rect(ox + 5, oy + 5, 2, 2, '#e0b99a')
    pm.rect(ox + 9, oy + 5, 4, 5, '#5d584c')
  },
  [TILE_ID.gravestone]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    drawStone(pm, ox, oy, '#77777c', '#8d8d93')
  },
  [TILE_ID.gravel]: drawGravel,
  [TILE_ID.stoneLantern]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    pm.rect(ox + 6, oy + 9, 4, 6, '#77777c')
    pm.rect(ox + 4, oy + 14, 8, 1, '#5b5b60')
    pm.rect(ox + 4, oy + 4, 8, 5, '#77777c')
    pm.rect(ox + 6, oy + 5, 4, 3, '#f2e3a0')
    pm.rect(ox + 3, oy + 2, 10, 2, '#5b5b60')
    pm.rect(ox + 6, oy + 1, 4, 1, '#5b5b60')
  },
  [TILE_ID.templeWall]: drawTempleWall,
  [TILE_ID.registerBox]: (pm, ox, oy) => {
    drawTempleWall(pm, ox, oy)
    pm.rect(ox + 1, oy + 5, 14, 9, '#2c1c14')
    pm.rect(ox + 2, oy + 6, 12, 7, '#5a3a26')
    pm.rect(ox + 2, oy + 9, 12, 1, '#2c1c14')
    for (const x of [4, 7, 10]) pm.rect(ox + x, oy + 7, 2, 2, '#c9b98a')
  },
  [TILE_ID.signboard]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    pm.rect(ox + 3, oy + 11, 2, 4, '#3b2a22')
    pm.rect(ox + 11, oy + 11, 2, 4, '#3b2a22')
    pm.rect(ox + 1, oy + 2, 14, 9, '#3b2a22')
    pm.rect(ox + 2, oy + 3, 12, 7, '#cfc8b4')
    for (const y of [4, 6, 8]) pm.rect(ox + 3, oy + y, 10, 1, '#5d584c')
  },
  [TILE_ID.nameplate]: (pm, ox, oy) => {
    drawHouseWall(pm, ox, oy)
    pm.rect(ox + 5, oy + 3, 6, 9, '#2c2018')
    pm.rect(ox + 6, oy + 4, 4, 7, '#a39c88')
    // รอยขูดชื่อออก
    pm.rect(ox + 7, oy + 5, 2, 5, '#77725f')
    pm.set(ox + 6, oy + 6, '#5d584c')
    pm.set(ox + 9, oy + 8, '#5d584c')
  },
  [TILE_ID.hedge]: (pm, ox, oy) => {
    drawGrass(pm, ox, oy)
    pm.rect(ox, oy + 2, TILE, 13, '#1c3324')
    speckle(pm, ox, oy + 2, '#1c3324', ['#25422f', '#15281c'], 97, 0.3)
    pm.rect(ox, oy, TILE, 2, '#18251f')
    pm.rect(ox, oy + 15, TILE, 1, '#101a14')
  },
  [TILE_ID.vending]: (pm, ox, oy) => {
    drawConcrete(pm, ox, oy)
    pm.rect(ox + 2, oy + 1, 12, 14, '#8f2f2f')
    pm.rect(ox + 3, oy + 2, 10, 6, '#e8e0c8')
    for (const x of [4, 7, 10]) pm.rect(ox + x, oy + 3, 2, 4, '#4f7fa8')
    pm.rect(ox + 3, oy + 9, 10, 1, '#5e1f1f')
    pm.rect(ox + 4, oy + 11, 8, 3, '#1b1d22')
  },
  [TILE_ID.renGrave]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    drawStone(pm, ox, oy, '#8f8f95', '#a8a8ae')
    // ดอกไม้สดหน้าหลุม
    pm.rect(ox + 2, oy + 12, 2, 3, '#2f5a3a')
    pm.set(ox + 2, oy + 11, '#d94b4b')
    pm.set(ox + 3, oy + 11, '#e8e0c8')
  },
}

// ---------- Tile ของ Phase 4 : ในบ้าน, ศาลเจ้า, โรงเรียน, ห้องใต้ดิน ----------

const drawTatami = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#737a52')
  for (let y = 1; y < TILE; y += 3) pm.rect(ox, oy + y, TILE, 1, '#687048')
  pm.rect(ox, oy, TILE, 1, '#4f5536')
  pm.rect(ox, oy, 1, TILE, '#4f5536')
}
const drawWoodFloor = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#5a4636')
  for (const y of [4, 9, 14]) pm.rect(ox, oy + y, TILE, 1, '#48382b')
  pm.rect(ox + 6, oy, 1, 4, '#48382b')
  pm.rect(ox + 11, oy + 5, 1, 4, '#48382b')
}
const drawShoji = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#d9d2bd')
  for (const x of [0, 5, 10, 15]) pm.rect(ox + x, oy, 1, 12, '#6b5a45')
  for (const y of [0, 6]) pm.rect(ox, oy + y, TILE, 1, '#6b5a45')
  pm.rect(ox, oy + 12, TILE, 4, '#3b2a1e')
}
const drawMetalFloor = (pm, ox, oy) => {
  pm.rect(ox, oy, TILE, TILE, '#2a2f38')
  pm.rect(ox, oy, TILE, 1, '#353b46')
  pm.rect(ox, oy, 1, TILE, '#353b46')
  pm.set(ox + 3, oy + 3, '#3f4652')
  pm.set(ox + 12, oy + 12, '#3f4652')
}

Object.assign(tilePainters, {
  [TILE_ID.tatami]: drawTatami,
  [TILE_ID.woodFloor]: drawWoodFloor,
  [TILE_ID.shoji]: drawShoji,
  [TILE_ID.lowTable]: (pm, ox, oy) => {
    drawTatami(pm, ox, oy)
    pm.rect(ox, oy + 4, TILE, 9, '#4a3324')
    pm.rect(ox, oy + 4, TILE, 1, '#6b4a32')
    pm.rect(ox + 3, oy + 7, 3, 3, '#d9d2bd')
    pm.rect(ox + 10, oy + 7, 3, 3, '#d9d2bd')
  },
  [TILE_ID.drawer]: (pm, ox, oy) => {
    pm.rect(ox, oy, TILE, TILE, '#3b2a1e')
    pm.rect(ox + 1, oy + 1, 14, 14, '#5a3f2c')
    for (const y of [5, 10]) pm.rect(ox + 1, oy + y, 14, 1, '#3b2a1e')
    for (const y of [3, 7, 12]) pm.rect(ox + 7, oy + y, 2, 1, '#c9b98a')
  },
  [TILE_ID.photoFrame]: (pm, ox, oy) => {
    drawShoji(pm, ox, oy)
    pm.rect(ox + 3, oy + 2, 10, 9, '#2c2018')
    pm.rect(ox + 4, oy + 3, 8, 7, '#b9a875')
    pm.rect(ox + 5, oy + 5, 2, 4, '#3a3f4b')
    pm.rect(ox + 8, oy + 6, 1, 3, '#3a3f4b')
    pm.rect(ox + 10, oy + 5, 1, 4, '#8a7f5e')
  },
  [TILE_ID.shoeRack]: (pm, ox, oy) => {
    drawWoodFloor(pm, ox, oy)
    pm.rect(ox + 1, oy + 3, 14, 11, '#2c2018')
    for (const y of [5, 10]) {
      pm.rect(ox + 2, oy + y, 4, 2, '#8a8f99')
      pm.rect(ox + 7, oy + y, 3, 2, '#7a2f2f')
      pm.rect(ox + 11, oy + y, 3, 2, '#d9d2bd')
    }
  },
  [TILE_ID.futon]: (pm, ox, oy) => {
    drawTatami(pm, ox, oy)
    pm.rect(ox + 1, oy + 2, 14, 13, '#c9cfd9')
    pm.rect(ox + 1, oy + 2, 14, 3, '#e8e4d8')
    pm.rect(ox + 1, oy + 9, 14, 1, '#9aa3b3')
  },
  [TILE_ID.torii]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    pm.rect(ox + 5, oy + 3, 6, 12, '#a3302a')
    pm.rect(ox + 5, oy + 3, 1, 12, '#c0463e')
    pm.rect(ox + 2, oy + 1, 12, 2, '#7d231f')
    pm.rect(ox + 4, oy + 14, 8, 2, '#2c2a26')
    for (const y of [6, 9, 12]) pm.rect(ox + 7, oy + y, 2, 1, '#5e1a17')
  },
  [TILE_ID.shrineWall]: (pm, ox, oy) => {
    pm.rect(ox, oy, TILE, TILE, '#d9d2bd')
    pm.rect(ox, oy, TILE, 3, '#8a2f2a')
    pm.rect(ox, oy + 12, TILE, 4, '#8a2f2a')
    for (const x of [0, 8]) pm.rect(ox + x, oy, 2, TILE, '#8a2f2a')
  },
  [TILE_ID.offeringBox]: (pm, ox, oy) => {
    drawGravel(pm, ox, oy)
    pm.rect(ox + 1, oy + 4, 14, 10, '#3b2a1e')
    pm.rect(ox + 2, oy + 5, 12, 8, '#6b4a32')
    for (let x = 3; x < 14; x += 3) pm.rect(ox + x, oy + 5, 1, 4, '#2c1c14')
  },
  [TILE_ID.desk]: (pm, ox, oy) => {
    drawWoodFloor(pm, ox, oy)
    pm.rect(ox + 1, oy + 3, 14, 8, '#8a6a48')
    pm.rect(ox + 1, oy + 3, 14, 1, '#a5825b')
    for (const x of [2, 12]) pm.rect(ox + x, oy + 11, 2, 4, '#3a3f4b')
  },
  [TILE_ID.blackboard]: (pm, ox, oy) => {
    drawWallBase(pm, ox, oy)
    pm.rect(ox, oy + 2, TILE, 11, '#2c2520')
    pm.rect(ox, oy + 3, TILE, 9, '#2f4a3a')
    pm.rect(ox + 3, oy + 5, 6, 1, '#cfd6cf')
    pm.rect(ox + 3, oy + 8, 9, 1, '#aeb8ae')
  },
  [TILE_ID.metalFloor]: drawMetalFloor,
  [TILE_ID.console]: (pm, ox, oy) => {
    drawMetalFloor(pm, ox, oy)
    pm.rect(ox + 1, oy + 2, 14, 13, '#14161b')
    pm.rect(ox + 2, oy + 3, 12, 7, '#12301f')
    for (const y of [4, 6, 8]) pm.rect(ox + 3, oy + y, 8, 1, '#4fd68a')
    pm.set(ox + 12, oy + 12, '#d94b4b')
    pm.set(ox + 9, oy + 12, '#d6bf5a')
  },
  [TILE_ID.metalWall]: (pm, ox, oy) => {
    pm.rect(ox, oy, TILE, TILE, '#1a1d24')
    pm.rect(ox, oy + 7, TILE, 2, '#b08a2a')
    pm.rect(ox, oy + 9, TILE, 1, '#101216')
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) pm.set(ox + x, oy + y, '#3f4652')
  },
})

function buildTileset() {
  const pm = new Pixmap(TILESET_COLUMNS * TILE, TILESET_ROWS * TILE)
  for (const [id, paint] of Object.entries(tilePainters)) {
    const index = Number(id)
    paint(pm, (index % TILESET_COLUMNS) * TILE, Math.floor(index / TILESET_COLUMNS) * TILE)
  }
  return pm
}

// ---------- ตัวละคร (16x24 ต่อเฟรม, 3 เฟรมต่อทิศ: ยืน, ก้าวซ้าย, ก้าวขวา) ----------

const FRAME_W = 16
const FRAME_H = 24
const DIRECTIONS = ['down', 'left', 'right', 'up']

// สีของตัวละครแต่ละตัว ; accent คือแถบสีที่คอ (ผ้าพันคอ, ปกเสื้อ) ; hat คือสีหมวก (ไม่มีไม่ต้องใส่)
const CHARACTERS = {
  ren: { hair: '#1b1b22', skin: '#e0b99a', body: '#46557a', shade: '#34405e', accent: '#b03a3a', legs: '#20232d' },
  kuroda: { hair: '#8a8a8a', skin: '#d2a98a', body: '#2b2b30', shade: '#1c1c20', accent: '#d9d4c2', legs: '#1c1c20' },
  station_master: { hair: '#2a2a30', skin: '#e0b99a', body: '#27375c', shade: '#1b2742', accent: '#d6bf5a', legs: '#1b2742', hat: '#1b2742' },
  shopkeeper: { hair: '#5a5148', skin: '#d8b092', body: '#b9a875', shade: '#998a5e', accent: '#6b4a32', legs: '#3a3f4b' },
  neighbor: { hair: '#3a302c', skin: '#e6c2a6', body: '#6f4f7a', shade: '#553c5e', accent: '#d9d4c2', legs: '#4a3550' },
  priest: { hair: '#d2a98a', skin: '#d2a98a', body: '#3a3028', shade: '#2a221c', accent: '#c98f3a', legs: '#2a221c' },
  hina: { hair: '#1b1b22', skin: '#e6c2a6', body: '#e8e4d8', shade: '#c9c4b4', accent: '#b03a3a', legs: '#a3302a' },
  yui: { hair: '#14141a', skin: '#ecc9ae', body: '#e8e4d8', shade: '#cfcabb', accent: '#c0392b', legs: '#3a3f5a' },
  mother: { hair: '#3a302c', skin: '#e0b99a', body: '#8a9a7a', shade: '#6f7d62', accent: '#e8e4d8', legs: '#5a5148' },
  other_ren: { hair: '#d9d4c2', skin: '#b9a898', body: '#2a2a30', shade: '#1c1c20', accent: '#6a6a78', legs: '#16161a' },
  student: { hair: '#1b1b22', skin: '#e6c2a6', body: '#27375c', shade: '#1b2742', accent: '#e8e4d8', legs: '#1b2742' },
}

function drawLegs(pm, ox, oy, columns, frame, color) {
  columns.forEach(([x, w], index) => {
    // เฟรม 1 ยกขาแรก เฟรม 2 ยกขาที่สอง
    const lifted = (frame === 1 && index === 0) || (frame === 2 && index === 1)
    const length = lifted ? 3 : 4
    pm.rect(ox + x, oy + 18, w, length, color)
    pm.rect(ox + x, oy + 18 + length, w, 1, '#0e0f14')
  })
}

function drawPerson(pm, ox, oy, direction, frame, c) {
  const side = direction === 'left' || direction === 'right'

  if (side) {
    drawLegs(pm, ox, oy, frame === 0 ? [[6, 4]] : [[5, 3], [8, 3]], frame, c.legs)
    pm.rect(ox + 5, oy + 10, 6, 8, c.body)
    pm.rect(ox + 7, oy + 11, 2, 5, c.shade)
    pm.rect(ox + 5, oy + 10, 6, 1, c.accent)
    pm.rect(ox + 4, oy + 2, 8, 8, c.hair)
    const faceX = direction === 'left' ? 4 : 8
    pm.rect(ox + faceX, oy + 6, 4, 4, c.skin)
    pm.set(ox + (direction === 'left' ? 5 : 10), oy + 7, '#1b1b22')
  } else {
    drawLegs(pm, ox, oy, [[5, 3], [8, 3]], frame, c.legs)
    pm.rect(ox + 4, oy + 10, 8, 8, c.body)
    pm.rect(ox + 3, oy + 11, 1, 5, c.shade)
    pm.rect(ox + 12, oy + 11, 1, 5, c.shade)
    pm.rect(ox + 4, oy + 2, 8, 8, c.hair)

    if (direction === 'down') {
      pm.rect(ox + 5, oy + 6, 6, 4, c.skin)
      pm.set(ox + 6, oy + 7, '#1b1b22')
      pm.set(ox + 9, oy + 7, '#1b1b22')
      pm.rect(ox + 5, oy + 10, 6, 1, c.accent)
      pm.rect(ox + 7, oy + 11, 2, 6, c.shade)
    } else {
      pm.rect(ox + 4, oy + 10, 8, 1, c.accent)
    }
  }

  if (c.hat) {
    pm.rect(ox + 3, oy + 1, 10, 3, c.hat)
    pm.rect(ox + 3, oy + 4, 10, 1, c.accent)
  }
}

function buildCharacterSheet(colors) {
  const pm = new Pixmap(FRAME_W * 3, FRAME_H * DIRECTIONS.length)
  DIRECTIONS.forEach((direction, row) => {
    for (let frame = 0; frame < 3; frame++) {
      drawPerson(pm, frame * FRAME_W, row * FRAME_H, direction, frame, colors)
    }
  })
  return pm
}

// เด็กหญิงร่มแดง : ร่มบังหน้าทุกทิศ ไม่มีท่าเดิน
function buildGirlSheet() {
  const pm = new Pixmap(FRAME_W * 3, FRAME_H * DIRECTIONS.length)
  DIRECTIONS.forEach((_, row) => {
    for (let frame = 0; frame < 3; frame++) {
      const ox = frame * FRAME_W
      const oy = row * FRAME_H
      pm.rect(ox + 6, oy + 19, 2, 3, '#e6c2a6')
      pm.rect(ox + 9, oy + 19, 2, 3, '#e6c2a6')
      pm.rect(ox + 5, oy + 12, 7, 8, '#d9d4c2')
      pm.rect(ox + 5, oy + 8, 7, 5, '#14141a')
      pm.rect(ox + 8, oy + 6, 1, 12, '#3a3028')
      pm.rect(ox + 1, oy + 5, 14, 4, '#b02a2a')
      pm.rect(ox + 3, oy + 3, 10, 2, '#b02a2a')
      pm.rect(ox + 6, oy + 2, 4, 1, '#b02a2a')
      pm.rect(ox + 1, oy + 8, 14, 1, '#7d1d1d')
    }
  })
  return pm
}

// ประตูสุสานที่คล้องโซ่ (วัตถุกีดขวางขนาด 1 Tile)
function buildGate() {
  const pm = new Pixmap(TILE, TILE)
  for (const x of [1, 5, 9, 13]) pm.rect(x, 1, 2, 14, '#2a2a30')
  pm.rect(0, 3, TILE, 1, '#3a3a42')
  pm.rect(0, 11, TILE, 1, '#3a3a42')
  for (let x = 2; x < 14; x += 2) pm.set(x, 7 + (x % 4 === 0 ? 0 : 1), '#9a9aa2')
  return pm
}

// ไอคอนของเกม : ร่มสีแดงบนพื้นมืด วาดที่ 16x16 แล้วขยายแบบพิกเซลคม
function buildIcon(scale) {
  const base = new Pixmap(16, 16)
  base.rect(0, 0, 16, 16, '#05060a')
  base.rect(5, 3, 6, 1, '#b02a2a')
  base.rect(3, 4, 10, 1, '#b02a2a')
  base.rect(2, 5, 12, 2, '#b02a2a')
  base.rect(2, 7, 12, 1, '#7d1d1d')
  for (const x of [2, 5, 8, 11]) base.set(x, 8, '#7d1d1d')
  base.rect(7, 2, 2, 1, '#e8e4d8')
  base.rect(7, 8, 1, 6, '#c9c4b4')
  base.rect(5, 13, 3, 1, '#c9c4b4')
  base.set(5, 12, '#c9c4b4')

  const icon = new Pixmap(16 * scale, 16 * scale)
  for (let y = 0; y < icon.height; y++) {
    for (let x = 0; x < icon.width; x++) {
      const from = (Math.floor(y / scale) * 16 + Math.floor(x / scale)) * 4
      icon.data.set(base.data.subarray(from, from + 4), (y * icon.width + x) * 4)
    }
  }
  return icon
}

function buildInteractMarker() {
  const pm = new Pixmap(7, 10)
  pm.rect(0, 0, 7, 8, '#14151b')
  pm.rect(1, 1, 5, 6, '#f2e3a0')
  pm.rect(3, 2, 1, 2, '#14151b')
  pm.set(3, 5, '#14151b')
  pm.rect(2, 8, 3, 1, '#14151b')
  pm.set(3, 9, '#14151b')
  return pm
}

// ---------- แผนที่ (รูปแบบ JSON ของ Tiled) ----------

// ตัวอักษรใน Layout -> [Tile ชั้นพื้น, Tile ชั้นสิ่งกีดขวาง]
const LEGEND = {
  '.': [TILE_ID.concrete, null],
  y: [TILE_ID.tactile, null],
  '=': [TILE_ID.track, null],
  '#': [TILE_ID.roof, TILE_ID.wall],
  X: [TILE_ID.roof, null],
  ',': [TILE_ID.grass, null],
  r: [TILE_ID.road, null],
  f: [TILE_ID.grass, TILE_ID.fence],
  b: [TILE_ID.concrete, TILE_ID.bench],
  n: [TILE_ID.roof, TILE_ID.board],
  k: [TILE_ID.roof, TILE_ID.locker],
  p: [TILE_ID.concrete, TILE_ID.phone],
  l: [TILE_ID.concrete, TILE_ID.lamp],
  d: [TILE_ID.doorFloor, null],
  t: [TILE_ID.grass, TILE_ID.tree],
  H: [TILE_ID.roof, TILE_ID.houseWall],
  R: [TILE_ID.roof, TILE_ID.tileRoof],
  D: [TILE_ID.roof, TILE_ID.houseDoor],
  W: [TILE_ID.roof, TILE_ID.window],
  S: [TILE_ID.roof, TILE_ID.awning],
  V: [TILE_ID.roof, TILE_ID.shopWindow],
  g: [TILE_ID.gravel, TILE_ID.gravestone],
  ':': [TILE_ID.gravel, null],
  L: [TILE_ID.gravel, TILE_ID.stoneLantern],
  T: [TILE_ID.roof, TILE_ID.templeWall],
  B: [TILE_ID.roof, TILE_ID.registerBox],
  c: [TILE_ID.gravel, TILE_ID.signboard],
  m: [TILE_ID.roof, TILE_ID.nameplate],
  h: [TILE_ID.grass, TILE_ID.hedge],
  v: [TILE_ID.concrete, TILE_ID.vending],
  G: [TILE_ID.gravel, TILE_ID.renGrave],
  a: [TILE_ID.tatami, null],
  o: [TILE_ID.woodFloor, null],
  J: [TILE_ID.roof, TILE_ID.shoji],
  u: [TILE_ID.tatami, TILE_ID.lowTable],
  e: [TILE_ID.woodFloor, TILE_ID.drawer],
  P: [TILE_ID.roof, TILE_ID.photoFrame],
  z: [TILE_ID.woodFloor, TILE_ID.shoeRack],
  F: [TILE_ID.tatami, TILE_ID.futon],
  I: [TILE_ID.gravel, TILE_ID.torii],
  A: [TILE_ID.roof, TILE_ID.shrineWall],
  O: [TILE_ID.gravel, TILE_ID.offeringBox],
  q: [TILE_ID.woodFloor, TILE_ID.desk],
  K: [TILE_ID.roof, TILE_ID.blackboard],
  i: [TILE_ID.metalFloor, null],
  C: [TILE_ID.metalFloor, TILE_ID.console],
  M: [TILE_ID.roof, TILE_ID.metalWall],
}

function row(width, fill, overrides = {}) {
  const cells = Array(width).fill(fill)
  for (const [column, char] of Object.entries(overrides)) cells[Number(column)] = char
  return cells.join('')
}

// ใส่ตัวอักษรเดียวกันในหลายคอลัมน์ : at('g', 4, 8) -> { 4: 'g', 8: 'g' }
const at = (char, ...columns) => Object.fromEntries(columns.map((column) => [column, char]))
// ช่วงคอลัมน์ต่อเนื่อง (รวมปลายทั้งสอง)
const span = (char, from, to) =>
  at(char, ...Array.from({ length: to - from + 1 }, (_, index) => from + index))

function prop(name, value) {
  return { name, type: 'string', value }
}

function buildMap(rows, objects) {
  const width = rows[0].length
  const height = rows.length
  const ground = []
  const obstacles = []
  rows.forEach((line, y) => {
    if (line.length !== width) throw new Error(`แถวที่ ${y} ยาว ${line.length} ไม่เท่ากับ ${width}`)
    for (const char of line) {
      const entry = LEGEND[char]
      if (!entry) throw new Error(`ไม่รู้จักตัวอักษร "${char}" ในแถวที่ ${y}`)
      ground.push(entry[0] + 1)
      obstacles.push(entry[1] === null ? 0 : entry[1] + 1)
    }
  })

  const tileLayer = (id, name, data) => ({
    id,
    name,
    type: 'tilelayer',
    width,
    height,
    x: 0,
    y: 0,
    opacity: 1,
    visible: true,
    data,
  })

  return {
    type: 'map',
    version: '1.10',
    tiledversion: '1.12.2',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    compressionlevel: -1,
    infinite: false,
    width,
    height,
    tilewidth: TILE,
    tileheight: TILE,
    nextlayerid: 4,
    nextobjectid: objects.length + 1,
    layers: [
      tileLayer(1, 'Ground', ground),
      tileLayer(2, 'Obstacles', obstacles),
      {
        id: 3,
        name: 'Objects',
        type: 'objectgroup',
        draworder: 'topdown',
        x: 0,
        y: 0,
        opacity: 1,
        visible: true,
        objects: objects.map((object, index) => ({
          id: index + 1,
          rotation: 0,
          visible: true,
          width: 0,
          height: 0,
          ...object,
        })),
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: 'placeholder-tiles',
        image: '../tilesets/placeholder-tiles.png',
        imagewidth: TILESET_COLUMNS * TILE,
        imageheight: TILESET_ROWS * TILE,
        tilewidth: TILE,
        tileheight: TILE,
        tilecount: TILESET_COLUMNS * TILESET_ROWS,
        columns: TILESET_COLUMNS,
        margin: 0,
        spacing: 0,
        tiles: SOLID_TILES.map((id) => ({
          id,
          properties: [{ name: 'collides', type: 'bool', value: true }],
        })),
      },
    ],
  }
}

// จุดกลางของ Tile (ตำแหน่งเท้าของตัวละครที่ยืนบน Tile นั้น)
const tileCenter = (tileX, tileY) => ({ x: tileX * TILE + TILE / 2, y: tileY * TILE + TILE / 2 })

const spawn = (name, tileX, tileY, facing) => ({
  name,
  type: 'spawn',
  point: true,
  ...tileCenter(tileX, tileY),
  properties: [prop('facing', facing)],
})

const interact = (name, tileX, tileY, tilesWide, dialogue) => ({
  name,
  type: 'interact',
  x: tileX * TILE,
  y: tileY * TILE,
  width: tilesWide * TILE,
  height: TILE,
  properties: [prop('dialogue', dialogue)],
})

// options.requires : เงื่อนไข (JSON) ที่ต้องเป็นจริงจึงผ่านได้ ; options.lockedDialogue : บทสนทนาเมื่อยังผ่านไม่ได้
const exit = (name, tileX, tileY, tilesWide, tilesHigh, targetMap, targetSpawn, options = {}) => ({
  name,
  type: 'exit',
  x: tileX * TILE,
  y: tileY * TILE,
  width: tilesWide * TILE,
  height: tilesHigh * TILE,
  properties: [
    prop('targetMap', targetMap),
    prop('targetSpawn', targetSpawn),
    ...(options.requires ? [prop('requires', JSON.stringify(options.requires))] : []),
    ...(options.lockedDialogue ? [prop('lockedDialogue', options.lockedDialogue)] : []),
  ],
})

// options.visibleWhen : เงื่อนไข (JSON) ที่ต้องเป็นจริงจึงปรากฏ
const npc = (name, tileX, tileY, sprite, facing, dialogue, options = {}) => ({
  name,
  type: 'npc',
  point: true,
  ...tileCenter(tileX, tileY),
  properties: [
    prop('sprite', sprite),
    prop('facing', facing),
    prop('dialogue', dialogue),
    ...(options.visibleWhen ? [prop('visibleWhen', JSON.stringify(options.visibleWhen))] : []),
  ],
})

function buildStationPlatform() {
  const W = 44
  const platform = (overrides = {}) => row(W, '.', { 0: 'f', [W - 1]: 'f', ...overrides })
  const door = at('d', 21, 22)
  const rows = [
    row(W, 't'),
    row(W, 't'),
    row(W, 't'),
    row(W, '='),
    row(W, '='),
    row(W, '='),
    row(W, 'y', { 0: 'f', [W - 1]: 'f' }),
    platform(at('l', 5, 16, 27, 38)),
    platform(at('b', 8, 9, 30, 31)),
    platform(),
    platform(),
    platform(),
    platform(),
    platform(),
    row(W, '#', { ...door, ...at('n', 18, 26), ...at('k', 30, 31) }),
    row(W, '#', door),
    row(W, '#', door),
    row(W, 'X'),
    row(W, 'X'),
    row(W, 'X'),
  ]
  return buildMap(rows, [
    spawn('start', 21.5, 10, 'down'),
    spawn('from_front', 21.5, 13, 'up'),
    interact('notice_board', 18, 14, 1, 'station_notice_board'),
    interact('timetable', 26, 14, 1, 'station_timetable'),
    interact('bench', 8, 8, 2, 'station_bench'),
    interact('locker', 30, 14, 2, 'station_locker'),
    exit('to_front', 21, 16, 2, 1, 'station_front', 'from_platform'),
  ])
}

function buildStationFront() {
  const W = 34
  const door = at('d', 16, 17)
  const plaza = (overrides = {}) => row(W, '.', { 0: 'f', [W - 1]: 'f', ...overrides })
  const grass = (overrides = {}) => row(W, ',', { 0: 't', [W - 1]: 't', ...overrides })
  const rows = [
    row(W, '#'),
    row(W, '#', door),
    row(W, '#', { ...door, 13: 'n' }),
    plaza(at('l', 11, 22)),
    plaza({ 6: 'p' }),
    plaza(at('b', 25, 26)),
    plaza(),
    plaza(),
    plaza(),
    row(W, 'r'),
    row(W, 'r'),
    row(W, 'r'),
    grass(),
    grass(at('t', 5, 12, 27)),
    grass({ 19: 't' }),
    grass(at('t', 8, 24)),
    grass(at('t', 3, 15, 29)),
    grass({ 21: 't' }),
    grass(at('t', 10, 26)),
    row(W, 't'),
    row(W, 't'),
    row(W, 't'),
  ]
  return buildMap(rows, [
    spawn('from_platform', 16.5, 3, 'down'),
    spawn('from_town', 31, 10, 'left'),
    interact('station_sign', 13, 2, 1, 'station_sign'),
    interact('public_telephone', 6, 4, 1, 'public_telephone'),
    npc('station_master', 20, 7, 'station_master', 'down', 'station_master'),
    exit('to_platform', 16, 1, 2, 1, 'station_platform', 'from_front'),
    // ออกไปเมืองได้เมื่อ Chapter 1 เริ่มแล้ว ; ก่อนหน้านั้นเป็นจุดเกิดฉากจบ Prologue
    exit('to_town', 33, 9, 1, 3, 'town_street', 'from_station', {
      requires: { flag: 'chapter1.started' },
      lockedDialogue: 'prologue_leave',
    }),
  ])
}

// ย่านร้านค้า : ร้านเรียงด้านเหนือ ถนนกลาง ซอยไปวัดอยู่ระหว่างร้าน
function buildTownStreet() {
  const W = 46
  const alley = at('.', 30, 31)
  const edges = { 0: 'h', [W - 1]: 'h' }
  const walk = (overrides = {}) => row(W, '.', { ...edges, ...overrides })
  const rows = [
    row(W, 'R', alley),
    row(W, 'R', alley),
    row(W, 'S', alley),
    row(W, 'H', {
      ...alley,
      ...at('V', 5, 11, 12, 22, 36, 37),
      ...at('D', 7, 14, 24, 39),
    }),
    walk({ ...at('l', 9, 27, 42), 18: 'v' }),
    walk(),
    walk(),
    row(W, 'r'),
    row(W, 'r'),
    row(W, 'r'),
    walk(),
    walk(),
    walk({ ...at('l', 15, 34), ...at('b', 21, 22) }),
    row(W, 'H', at('W', 4, 10, 17, 25, 33, 40)),
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'R'),
  ]
  return buildMap(rows, [
    spawn('from_station', 2, 8, 'right'),
    spawn('from_residential', 43, 8, 'left'),
    spawn('from_temple', 30.5, 2, 'down'),
    interact('shop_window', 11, 3, 2, 'ch1_shop_window'),
    interact('studio_door', 14, 3, 1, 'ch1_studio_door'),
    interact('vending', 18, 4, 1, 'ch1_vending'),
    interact('closed_shop_a', 7, 3, 1, 'ch1_closed_shop'),
    interact('closed_shop_b', 24, 3, 1, 'ch1_closed_shop'),
    interact('closed_shop_c', 39, 3, 1, 'ch1_closed_shop'),
    npc('shopkeeper', 15, 5, 'shopkeeper', 'down', 'ch1_shopkeeper'),
    npc('kuroda', 33, 11, 'kuroda', 'up', 'ch1_kuroda'),
    exit('to_station', 0, 7, 1, 3, 'station_front', 'from_town'),
    exit('to_residential', 45, 7, 1, 3, 'town_residential', 'from_street'),
    exit('to_temple', 30, 0, 2, 1, 'town_temple', 'from_street'),
  ])
}

// ย่านบ้าน : บ้านเรียงด้านเหนือ บ้านของครอบครัวอากิยามะอยู่กลาง
function buildTownResidential() {
  const W = 40
  const edges = { 0: 'h', [W - 1]: 'h' }
  const walk = (overrides = {}) => row(W, '.', { ...edges, ...overrides })
  const rows = [
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'H', {
      ...at('W', 4, 8, 17, 24, 32, 37),
      ...at('D', 6, 20, 35),
      22: 'm',
      ...at('h', 12, 13, 28, 29),
    }),
    walk(at('l', 10, 30)),
    walk(),
    walk(),
    row(W, 'r'),
    row(W, 'r'),
    row(W, 'r'),
    walk(),
    walk(),
    walk(at('b', 6, 7)),
    row(W, 'H', { ...at('W', 5, 14, 22, 31), ...at('f', 19, 20) }),
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'R'),
  ]
  return buildMap(rows, [
    spawn('from_street', 2, 7, 'right'),
    spawn('from_house', 20, 3, 'down'),
    spawn('from_forest', 37, 7, 'left'),
    interact('school_gate', 19, 12, 2, 'ch5_school_gate'),
    // ทางเข้าป่าไปศาลเจ้าเก่า เปิดเมื่อ Chapter 3 เริ่ม
    exit('to_forest', 39, 6, 1, 3, 'old_shrine', 'from_town', {
      requires: { flag: 'chapter3.started' },
      lockedDialogue: 'ch3_path_locked',
    }),
    interact('house_door', 20, 2, 1, 'ch1_house_door'),
    interact('nameplate', 22, 2, 1, 'ch1_nameplate'),
    interact('other_house_a', 6, 2, 1, 'ch1_other_house'),
    interact('other_house_b', 35, 2, 1, 'ch1_other_house'),
    npc('neighbor', 27, 4, 'neighbor', 'left', 'ch1_neighbor'),
    exit('to_street', 0, 6, 1, 3, 'town_street', 'from_residential'),
  ])
}

// วัดและสุสาน : เข้าจากทิศใต้ โถงวัดอยู่กลาง สุสานอยู่ด้านเหนือหลังรั้ว
function buildTownTemple() {
  const W = 40
  const edges = { 0: 't', [W - 1]: 't' }
  const yard = (overrides = {}) => row(W, ':', { ...edges, ...overrides })
  const path = at(':', 17, 18)
  const hallRoof = span('R', 10, 25)
  const hallWall = span('T', 10, 25)
  const rows = [
    row(W, 't'),
    row(W, 't'),
    yard(),
    yard({ 4: 'G', ...at('g', 8, 12, 16, 20, 24, 28, 32) }),
    yard(),
    yard(at('g', 6, 10, 14, 18, 22, 26, 30, 34)),
    yard(),
    row(W, 'f', { ...edges, ...at('d', 31, 32) }),
    yard(),
    yard(hallRoof),
    yard(hallRoof),
    yard(hallWall),
    yard({ ...hallWall, ...at('B', 17, 18) }),
    yard(),
    yard({ 26: 'c' }),
    yard(at('L', 14, 21)),
    yard(),
    yard(),
    yard(),
    yard(at('L', 14, 21)),
    yard(),
    yard(),
    yard(),
    row(W, 'f', { ...edges, ...path }),
    row(W, ',', { ...edges, ...path }),
    row(W, ',', { ...edges, ...path, ...at('t', 6, 28) }),
    row(W, ',', { ...edges, ...path, ...at('t', 11, 33) }),
    row(W, ',', { ...edges, ...path }),
  ]
  const registerSolved = { puzzleSolved: 'temple_register' }
  return buildMap(rows, [
    spawn('from_street', 17.5, 26, 'up'),
    interact('register_box', 17, 12, 2, 'ch1_register_box'),
    interact('calendar_sign', 26, 14, 1, 'ch1_calendar_sign'),
    interact('ren_grave', 4, 3, 1, 'ch1_grave'),
    interact('old_grave_a', 12, 3, 1, 'ch1_old_grave'),
    interact('old_grave_b', 22, 5, 1, 'ch1_old_grave'),
    npc('priest', 24, 17, 'priest', 'left', 'ch1_priest'),
    // ประตูสุสานคล้องโซ่ไว้ หายไปเมื่อผู้เล่นอ่านสมุดผู้เสียชีวิตแล้ว
    npc('cemetery_gate_left', 31, 7, 'cemetery-gate', 'down', 'ch1_cemetery_gate', {
      visibleWhen: { not: registerSolved },
    }),
    npc('cemetery_gate_right', 32, 7, 'cemetery-gate', 'down', 'ch1_cemetery_gate', {
      visibleWhen: { not: registerSolved },
    }),
    npc('red_umbrella_girl', 2, 4, 'girl', 'right', 'ch1_girl', { visibleWhen: registerSolved }),
    exit('to_street', 17, 27, 2, 1, 'town_street', 'from_temple'),
  ])
}

// ---------- แผนที่ของ Phase 4 ----------

// ทางออกที่พากลับไปตำแหน่งก่อนเข้า Memory Fragment
const RETURN = '@return'
// ทางออกที่ผ่านด้วยการเดินไม่ได้ ใช้บทสนทนาเป็นตัวตัดสินว่าจะพาไปไหน
const NEVER = { flag: 'never' }

// บ้านอากิยามะ : ห้องเสื่อด้านใน โถงพื้นไม้หน้าประตู (ใช้ทั้งบ้านจริงและบ้านในความทรงจำ)
function houseRows() {
  const W = 30
  const blank = row(W, 'X')
  const wall = (overrides = {}) => row(W, 'X', { ...span('J', 5, 24), ...overrides })
  const room = (fill, overrides = {}) =>
    row(W, 'X', { 5: 'J', ...span(fill, 6, 23), 24: 'J', ...overrides })
  return [
    blank,
    blank,
    blank,
    wall({ 14: 'P' }),
    room('a', { ...at('F', 7, 8), 21: 'e' }),
    room('a'),
    room('a'),
    room('a', at('u', 13, 14)),
    room('a'),
    room('a'),
    room('o', { 8: 'z' }),
    room('o'),
    wall(at('d', 14, 15)),
    blank,
    blank,
    blank,
    blank,
  ]
}

function buildHouseInterior() {
  return buildMap(houseRows(), [
    spawn('entrance', 14.5, 11, 'up'),
    interact('family_photo', 14, 3, 1, 'ch2_family_photo'),
    interact('table', 13, 7, 2, 'ch2_table'),
    interact('drawer', 21, 4, 1, 'ch2_drawer'),
    interact('shoe_rack', 8, 10, 1, 'ch2_shoes'),
    interact('futon', 7, 4, 2, 'ch2_futon'),
    exit('to_street', 14, 12, 2, 1, 'town_residential', 'from_house'),
  ])
}

function buildMemoryHouse() {
  return buildMap(houseRows(), [
    spawn('entrance', 14.5, 11, 'up'),
    interact('table', 13, 7, 2, 'ch2_mem_table'),
    npc('mother', 10, 6, 'mother', 'down', 'ch2_mem_mother'),
    npc('yui', 17, 8, 'yui', 'left', 'ch2_mem_yui'),
    exit('leave', 14, 12, 2, 1, RETURN, RETURN),
  ])
}

// ศาลเจ้าเก่ากลางป่า : อาคารศาลเจ้าด้านเหนือ เสาโทริอิ 4 ต้นเรียงสองข้างทางเดิน (ใช้ซ้ำกับความทรงจำคืนเกิดเหตุ)
function shrineRows() {
  const W = 34
  const edges = { 0: 't', [W - 1]: 't' }
  const yard = (overrides = {}) => row(W, ':', { ...edges, ...overrides })
  const path = at(':', 16, 17)
  return [
    row(W, 't'),
    row(W, 't'),
    yard(),
    yard(span('R', 12, 21)),
    yard(span('R', 12, 21)),
    yard(span('A', 12, 21)),
    yard(at('O', 16, 17)),
    yard({ 9: 'c' }),
    yard(),
    yard(),
    yard(at('I', 14, 19)),
    yard(),
    yard(),
    yard(),
    yard(),
    yard(at('I', 14, 19)),
    yard(),
    yard(),
    yard(),
    yard(),
    yard(),
    row(W, 'f', { ...edges, ...path }),
    row(W, ',', { ...edges, ...path }),
    row(W, ',', { ...edges, ...path }),
  ]
}

function buildOldShrine() {
  return buildMap(shrineRows(), [
    spawn('from_town', 16.5, 22, 'up'),
    interact('torii_pine', 14, 10, 1, 'ch3_torii_pine'),
    interact('torii_plum', 19, 10, 1, 'ch3_torii_plum'),
    interact('torii_bamboo', 14, 15, 1, 'ch3_torii_bamboo'),
    interact('torii_cherry', 19, 15, 1, 'ch3_torii_cherry'),
    interact('offering_box', 16, 6, 2, 'ch3_offering_box'),
    interact('ema', 9, 7, 1, 'ch3_ema'),
    npc('hina', 22, 8, 'hina', 'left', 'ch3_hina'),
    exit('to_town', 16, 23, 2, 1, 'town_residential', 'from_forest'),
  ])
}

function buildMemoryNight() {
  return buildMap(shrineRows(), [
    spawn('start', 16.5, 20, 'up'),
    npc('yui', 16, 8, 'yui', 'down', 'ch8_yui'),
    npc('mother', 20, 9, 'mother', 'left', 'ch8_mother'),
    npc('hina', 12, 9, 'hina', 'right', 'ch8_hina', {
      visibleWhen: { flag: 'hinaTrust', atLeast: 2 },
    }),
    npc('other_ren', 22, 13, 'other_ren', 'left', 'ch8_other', {
      visibleWhen: { flag: 'ch6.confronted' },
    }),
    npc('girl', 10, 13, 'girl', 'right', 'ch8_girl'),
  ])
}

// ห้องเรียนในความทรงจำ : กระดานดำด้านเหนือ โต๊ะเรียน 3 แถว ตู้เก็บอุปกรณ์มุมขวาบน
function buildMemorySchool() {
  const W = 34
  const blank = row(W, 'X')
  const room = (overrides = {}) =>
    row(W, 'X', { 3: '#', ...span('o', 4, 29), 30: '#', ...overrides })
  const desks = at('q', 8, 11, 14, 17, 20, 23)
  const rows = [
    blank,
    blank,
    row(W, 'X', { ...span('#', 3, 30), ...at('K', 15, 16, 17) }),
    room({ 28: 'e' }),
    room({ 16: 'q' }),
    room(),
    room(desks),
    room(),
    room(desks),
    room(),
    room(desks),
    room(),
    room(),
    room(),
    row(W, 'X', { ...span('#', 3, 30), ...at('d', 6, 7) }),
    blank,
    blank,
    blank,
  ]
  return buildMap(rows, [
    spawn('start', 6.5, 13, 'up'),
    interact('blackboard', 15, 2, 3, 'ch5_blackboard'),
    interact('register', 16, 4, 1, 'ch5_register'),
    interact('desk16', 14, 8, 1, 'ch5_desk16'),
    interact('desk17', 17, 8, 1, 'ch5_desk17'),
    interact('cabinet', 28, 3, 1, 'ch5_cabinet'),
    npc('hina_student', 21, 8, 'student', 'left', 'ch5_hina_student'),
    exit('leave', 6, 14, 2, 1, RETURN, RETURN),
  ])
}

// อีกฟากหนึ่ง : ถนนร้านค้าที่บิดเบี้ยว ทางออกทุกทางวนกลับมาที่เดิมจนกว่าจะเดินตามเด็กหญิงร่มแดงถูกลำดับ
function buildOtherSide() {
  const W = 34
  const alley = at('.', 16, 17)
  const walk = (overrides = {}) => row(W, '.', { 0: 'h', [W - 1]: 'h', ...overrides })
  const rows = [
    row(W, 'R', alley),
    row(W, 'R', alley),
    row(W, 'S', alley),
    row(W, 'H', { ...alley, ...at('V', 5, 11, 26), ...at('D', 8, 22), 24: 'n' }),
    walk(at('l', 9, 27)),
    walk(),
    walk(),
    row(W, 'r'),
    row(W, 'r'),
    row(W, 'r'),
    walk(),
    walk(),
    walk(at('l', 14, 30)),
    row(W, 'H', at('W', 6, 15, 24)),
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'R'),
    row(W, 'R'),
  ]
  const step = (value) => ({ flag: 'ch6.step', equals: value })
  const loop = (name, x, y, w, h, dialogue) =>
    exit(name, x, y, w, h, 'other_side', 'center', { requires: NEVER, lockedDialogue: dialogue })
  return buildMap(rows, [
    spawn('center', 16.5, 8, 'down'),
    interact('sign', 24, 3, 1, 'ch6_sign'),
    npc('shopkeeper', 10, 5, 'shopkeeper', 'down', 'ch6_shopkeeper'),
    npc('girl_west', 3, 5, 'girl', 'left', 'ch6_girl', {
      visibleWhen: { not: { flag: 'ch6.step', atLeast: 1 } },
    }),
    npc('girl_north', 19, 4, 'girl', 'up', 'ch6_girl', { visibleWhen: step(1) }),
    npc('girl_east', 30, 5, 'girl', 'right', 'ch6_girl', { visibleWhen: step(2) }),
    loop('west', 0, 7, 1, 3, 'ch6_exit_west'),
    loop('east', 33, 7, 1, 3, 'ch6_exit_east'),
    loop('north', 16, 0, 2, 1, 'ch6_exit_north'),
  ])
}

// ใจกลางของอีกฟากหนึ่ง : ลานปิดที่มีกระจกบานเดียว
function buildOtherCore() {
  const W = 30
  const blank = row(W, 'X')
  const rows = [
    blank,
    blank,
    blank,
    row(W, 'X', { ...span('#', 6, 23), 14: 'P' }),
    ...Array.from({ length: 9 }, () => row(W, 'X', { 6: '#', ...span('.', 7, 22), 23: '#' })),
    row(W, 'X', span('#', 6, 23)),
    blank,
    blank,
    blank,
  ]
  return buildMap(rows, [
    spawn('start', 14.5, 11, 'up'),
    interact('mirror', 14, 3, 1, 'ch6_mirror'),
    npc('other_ren', 15, 7, 'other_ren', 'down', 'ch6_other_ren'),
    npc('kuroda', 20, 9, 'kuroda', 'left', 'ch7_kuroda_core', {
      visibleWhen: { flag: 'ch6.confronted' },
    }),
  ])
}

// ห้องใต้ดินใต้วัด : ห้องบนมีเครื่องบันทึก 4 เครื่อง ประตูกลางกั้นห้องแกนกลางด้านล่าง
function buildUnderground() {
  const W = 34
  const room = (overrides = {}) => row(W, 'M', { ...span('i', 2, 31), ...overrides })
  const rows = [
    row(W, 'M'),
    row(W, 'M'),
    room(),
    room(at('C', 6, 12, 18, 24)),
    room(),
    room(),
    room(),
    room(),
    room(),
    row(W, 'M', at('i', 16, 17)),
    room(),
    room(),
    room({ 28: 'C' }),
    room(),
    room(at('C', 16, 17)),
    room(),
    room(),
    row(W, 'M'),
    row(W, 'M'),
    row(W, 'M'),
  ]
  const locked = { not: { puzzleSolved: 'facility_timeline' } }
  return buildMap(rows, [
    spawn('start', 16.5, 7, 'down'),
    interact('log_festival', 6, 3, 1, 'ch7_log_festival'),
    interact('log_alarm', 12, 3, 1, 'ch7_log_alarm'),
    interact('log_yui', 18, 3, 1, 'ch7_log_yui'),
    interact('log_save', 24, 3, 1, 'ch7_log_save'),
    interact('core', 16, 14, 2, 'ch7_core'),
    interact('secret_log', 28, 12, 1, 'ch7_secret_log'),
    npc('kuroda', 8, 6, 'kuroda', 'down', 'ch7_kuroda'),
    npc('core_door_left', 16, 9, 'cemetery-gate', 'down', 'ch7_core_door', { visibleWhen: locked }),
    npc('core_door_right', 17, 9, 'cemetery-gate', 'down', 'ch7_core_door', { visibleWhen: locked }),
  ])
}

// ---------- เขียนไฟล์ ----------

function write(relativePath, content) {
  const file = join(root, relativePath)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
  console.log('เขียนไฟล์', relativePath)
}

function writeMap(relativePath, map) {
  if (existsSync(join(root, relativePath)) && !force) {
    console.log('ข้าม (มีอยู่แล้ว)', relativePath)
    return
  }
  write(relativePath, JSON.stringify(map) + '\n')
}

write('public/assets/tilesets/placeholder-tiles.png', encodePng(buildTileset()))
write('public/assets/effects/interact-marker.png', encodePng(buildInteractMarker()))
write('public/favicon.png', encodePng(buildIcon(2)))
write('public/icon-192.png', encodePng(buildIcon(12)))
write('public/icon-512.png', encodePng(buildIcon(32)))
write('public/assets/effects/cemetery-gate.png', encodePng(buildGate()))
for (const [id, colors] of Object.entries(CHARACTERS)) {
  write(`public/assets/characters/${id}-placeholder.png`, encodePng(buildCharacterSheet(colors)))
}
write('public/assets/characters/girl-placeholder.png', encodePng(buildGirlSheet()))

writeMap('public/assets/maps/station_platform.tmj', buildStationPlatform())
writeMap('public/assets/maps/station_front.tmj', buildStationFront())
writeMap('public/assets/maps/town_street.tmj', buildTownStreet())
writeMap('public/assets/maps/town_residential.tmj', buildTownResidential())
writeMap('public/assets/maps/town_temple.tmj', buildTownTemple())
writeMap('public/assets/maps/house_interior.tmj', buildHouseInterior())
writeMap('public/assets/maps/memory_house.tmj', buildMemoryHouse())
writeMap('public/assets/maps/old_shrine.tmj', buildOldShrine())
writeMap('public/assets/maps/memory_school.tmj', buildMemorySchool())
writeMap('public/assets/maps/other_side.tmj', buildOtherSide())
writeMap('public/assets/maps/other_core.tmj', buildOtherCore())
writeMap('public/assets/maps/underground.tmj', buildUnderground())
writeMap('public/assets/maps/memory_night.tmj', buildMemoryNight())
