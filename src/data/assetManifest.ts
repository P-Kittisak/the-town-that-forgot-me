import type { AmbienceId } from '../engine/audio/sounds'

// รายการ Asset ทั้งหมดของเกม ทุกไฟล์ต้องลงทะเบียนที่นี่พร้อมที่มาและสิทธิ์การใช้
// (เสียงทั้งหมดสังเคราะห์ด้วยโค้ดใน src/engine/audio จึงไม่มีไฟล์เสียงในรายการนี้)

export type AssetLicense = {
  // ที่มาของไฟล์
  source: string
  // เงื่อนไขการใช้
  terms: string
}

type AssetBase = {
  id: string
  path: string
  license: AssetLicense
}

// prop = วัตถุกีดขวางขนาด 1 Tile ที่วางในแผนที่แบบเดียวกับตัวละคร (เช่น ประตูที่ปิดอยู่)
export type ImageAsset = AssetBase & { category: 'tileset' | 'effect' | 'prop' }

export type SpriteSheetAsset = AssetBase & {
  category: 'character'
  frameWidth: number
  frameHeight: number
  animation: {
    // ลำดับทิศของแต่ละแถวในภาพ
    directions: readonly ['down', 'left', 'right', 'up']
    framesPerDirection: number
    // ลำดับเฟรมตอนเดิน (เลขเฟรมภายในแถว)
    walkCycle: readonly number[]
    frameRate: number
  }
}

export type MapAsset = AssetBase & {
  category: 'map'
  // ชื่อ Tileset ในไฟล์แผนที่ -> id ของภาพ Tileset
  tilesets: Record<string, string>
  // เสียงบรรยากาศของแผนที่
  ambience: AmbienceId
  // true = แสดงภาพแบบบิดเบือน (พื้นที่ความทรงจำ และอีกฟากหนึ่งของเมือง)
  distorted?: boolean
}

export type AssetEntry = ImageAsset | SpriteSheetAsset | MapAsset

const PLACEHOLDER: AssetLicense = {
  source: 'วาดด้วยโค้ดใน tools/generate-placeholder-assets.mjs',
  terms: 'ทำขึ้นเองสำหรับโปรเจกต์นี้ ใช้แทนชั่วคราวจนกว่าจะมีภาพจริง',
}

const character = (id: string): SpriteSheetAsset => ({
  id,
  path: `assets/characters/${id}-placeholder.png`,
  category: 'character',
  frameWidth: 16,
  frameHeight: 24,
  animation: {
    directions: ['down', 'left', 'right', 'up'],
    framesPerDirection: 3,
    walkCycle: [1, 0, 2, 0],
    frameRate: 8,
  },
  license: PLACEHOLDER,
})

export const PLAYER_SHEET = character('ren')

export const INTERACT_MARKER: ImageAsset = {
  id: 'interact-marker',
  path: 'assets/effects/interact-marker.png',
  category: 'effect',
  license: PLACEHOLDER,
}

const PLACEHOLDER_TILES: ImageAsset = {
  id: 'placeholder-tiles',
  path: 'assets/tilesets/placeholder-tiles.png',
  category: 'tileset',
  license: PLACEHOLDER,
}

const placeholderMap = (id: string, ambience: AmbienceId, distorted = false): MapAsset => ({
  id,
  path: `assets/maps/${id}.tmj`,
  category: 'map',
  tilesets: { 'placeholder-tiles': PLACEHOLDER_TILES.id },
  ambience,
  distorted,
  license: PLACEHOLDER,
})

export const ASSETS: readonly AssetEntry[] = [
  PLACEHOLDER_TILES,
  INTERACT_MARKER,
  {
    id: 'cemetery-gate',
    path: 'assets/effects/cemetery-gate.png',
    category: 'prop',
    license: PLACEHOLDER,
  },
  PLAYER_SHEET,
  character('kuroda'),
  character('station_master'),
  character('shopkeeper'),
  character('neighbor'),
  character('priest'),
  character('girl'),
  character('hina'),
  character('yui'),
  character('mother'),
  character('other_ren'),
  character('student'),
  placeholderMap('station_platform', 'station'),
  placeholderMap('station_front', 'station'),
  placeholderMap('town_street', 'town'),
  placeholderMap('town_residential', 'town'),
  placeholderMap('town_temple', 'temple'),
  placeholderMap('house_interior', 'house'),
  placeholderMap('old_shrine', 'temple'),
  placeholderMap('underground', 'underground'),
  placeholderMap('memory_house', 'memory', true),
  placeholderMap('memory_school', 'memory', true),
  placeholderMap('memory_night', 'memory', true),
  placeholderMap('other_side', 'memory', true),
  placeholderMap('other_core', 'memory', true),
]

export function getAsset(id: string): AssetEntry | undefined {
  return ASSETS.find((asset) => asset.id === id)
}

export function getMapAsset(id: string): MapAsset | undefined {
  return ASSETS.find((asset): asset is MapAsset => asset.category === 'map' && asset.id === id)
}
