import manifest from '../../public/data/game.json'
import en from '../../public/data/localization/en.json'
import th from '../../public/data/localization/th.json'
import type {
  ChapterFile,
  GameContent,
  GameManifestFile,
  PuzzleFile,
  QuestFile,
} from '../../src/engine/content/types'
import { parseMapObjects, type MapObjects, type RawMapObject } from '../../src/game/world/mapObjects'
import type { DialogueFile } from '../../src/types/dialogue'

// ข้อมูลจริงของเกม ประกอบแบบเดียวกับที่ตัวโหลดข้อมูลทำตอนเปิดเกม
// โหลดทุกไฟล์ในโฟลเดอร์ข้อมูล แล้วเรียงตามรายชื่อ Chapter ใน game.json

const gameManifest = manifest as unknown as GameManifestFile

// ไฟล์ทั้งหมดในโฟลเดอร์ -> ข้อมูลของแต่ละ Chapter ตามลำดับใน game.json
function byChapter<T>(files: Record<string, unknown>): T[] {
  return gameManifest.chapters.map((chapter) => {
    const path = Object.keys(files).find((key) => key.endsWith(`/${chapter}.json`))
    if (!path) throw new Error(`ไม่พบไฟล์ของ ${chapter}`)
    return files[path] as T
  })
}

// ตัวเลือกของ import.meta.glob ต้องเขียนตรงๆ ทุกครั้ง ใช้ตัวแปรแทนไม่ได้
const chapters = byChapter<ChapterFile>(
  import.meta.glob('../../public/data/chapters/*.json', { eager: true, import: 'default' }),
)
const quests = byChapter<QuestFile>(
  import.meta.glob('../../public/data/quests/*.json', { eager: true, import: 'default' }),
)
const puzzles = byChapter<PuzzleFile>(
  import.meta.glob('../../public/data/puzzles/*.json', { eager: true, import: 'default' }),
)

export const realContent: GameContent = {
  newGame: gameManifest.newGame,
  items: chapters.flatMap((file) => file.items),
  hypotheses: chapters.flatMap((file) => file.hypotheses),
  cards: chapters.flatMap((file) => file.cards ?? []),
  memories: chapters.flatMap((file) => file.memories ?? []),
  endings: gameManifest.endings ?? [],
  quests: quests.flatMap((file) => file.quests),
  puzzles: puzzles.flatMap((file) => file.puzzles),
}

export const realDialogues = byChapter<DialogueFile>(
  import.meta.glob('../../public/data/dialogues/*.json', { eager: true, import: 'default' }),
)

export const tables: Record<'th' | 'en', Record<string, string>> = { th, en }

// ---------- แผนที่ ----------

export type TiledMap = {
  width: number
  height: number
  tilewidth: number
  layers: { name: string; data?: number[]; objects?: RawMapObject[] }[]
  tilesets: { firstgid: number; tiles?: { id: number; properties?: { name: string; value: unknown }[] }[] }[]
}

const mapFiles = import.meta.glob('../../public/assets/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

// แผนที่ทุกไฟล์ : id -> ข้อมูลดิบของ Tiled
export const realMaps: Record<string, TiledMap> = Object.fromEntries(
  Object.entries(mapFiles).map(([path, raw]) => [
    path.slice(path.lastIndexOf('/') + 1).replace('.tmj', ''),
    JSON.parse(raw) as TiledMap,
  ]),
)

export const realMapObjects: Record<string, MapObjects> = Object.fromEntries(
  Object.entries(realMaps).map(([id, map]) => [
    id,
    parseMapObjects(map.layers.find((layer) => layer.name === 'Objects')?.objects ?? []),
  ]),
)
