import { describe, expect, it } from 'vitest'
import { ASSETS, getAsset, getMapAsset } from '../../src/data/assetManifest'
import { validateContent } from '../../src/engine/content/contentValidation'
import type { Condition } from '../../src/engine/state/types'
import { parseMapObjects, RETURN_TARGET } from '../../src/game/world/mapObjects'
import { realContent, realDialogues, realMapObjects, realMaps, tables, type TiledMap } from './realContent'

describe('parseMapObjects', () => {
  it('แยกวัตถุตามประเภทและอ่าน Property', () => {
    const result = parseMapObjects([
      { name: 'start', type: 'spawn', x: 10, y: 20, properties: [{ name: 'facing', value: 'up' }] },
      {
        name: 'board',
        type: 'interact',
        x: 1,
        y: 2,
        width: 16,
        height: 16,
        properties: [{ name: 'dialogue', value: 'talk' }],
      },
      { name: 'door', type: 'exit', properties: { targetMap: 'other', targetSpawn: 'in' } },
      { name: 'decoration', type: 'unknown' },
    ])

    expect(result.spawns.start).toEqual({ name: 'start', x: 10, y: 20, facing: 'up' })
    expect(result.interactables).toEqual([
      { name: 'board', x: 1, y: 2, width: 16, height: 16, dialogue: 'talk' },
    ])
    expect(result.exits[0]).toMatchObject({ targetMap: 'other', targetSpawn: 'in' })
    expect(result.exits[0].requires).toBeUndefined()
  })

  it('จุดเกิดที่ไม่ระบุทิศ หันลง', () => {
    expect(parseMapObjects([{ name: 'a', type: 'spawn' }]).spawns.a.facing).toBe('down')
  })

  it('อ่านตัวละคร และเงื่อนไขที่เขียนเป็น JSON', () => {
    const result = parseMapObjects([
      {
        name: 'guard',
        type: 'npc',
        x: 40,
        y: 56,
        properties: [
          { name: 'sprite', value: 'kuroda' },
          { name: 'dialogue', value: 'hello' },
          { name: 'facing', value: 'left' },
          { name: 'visibleWhen', value: '{"not":{"flag":"gone"}}' },
        ],
      },
      {
        name: 'gate',
        type: 'exit',
        properties: [
          { name: 'targetMap', value: 'town' },
          { name: 'targetSpawn', value: 'in' },
          { name: 'requires', value: '{"flag":"open"}' },
          { name: 'lockedDialogue', value: 'locked' },
        ],
      },
    ])

    expect(result.npcs).toEqual([
      {
        name: 'guard',
        x: 40,
        y: 56,
        sprite: 'kuroda',
        facing: 'left',
        dialogue: 'hello',
        visibleWhen: { not: { flag: 'gone' } },
      },
    ])
    expect(result.exits[0]).toMatchObject({ requires: { flag: 'open' }, lockedDialogue: 'locked' })
  })

  it('แจ้งข้อผิดพลาดเมื่อวัตถุขาด Property ที่จำเป็น หรือเงื่อนไขไม่ใช่ JSON', () => {
    expect(() => parseMapObjects([{ name: 'board', type: 'interact' }])).toThrow('dialogue')
    expect(() => parseMapObjects([{ name: 'door', type: 'exit' }])).toThrow('targetMap')
    expect(() => parseMapObjects([{ name: 'man', type: 'npc' }])).toThrow('sprite')
    expect(() =>
      parseMapObjects([
        {
          name: 'man',
          type: 'npc',
          properties: { sprite: 'kuroda', dialogue: 'x', visibleWhen: 'flag: open' },
        },
      ]),
    ).toThrow('visibleWhen')
  })
})

// ---------- ตรวจว่าเดินถึงได้จริง ----------

const TILE = 16
const key = (x: number, y: number) => `${x},${y}`

// ช่องที่เดินไม่ได้ : Tile ที่มี Property collides ใน Layer ใดก็ตาม
function solidGrid(map: TiledMap): boolean[][] {
  const solidTiles = new Set<number>()
  for (const tileset of map.tilesets) {
    for (const tile of tileset.tiles ?? []) {
      if (tile.properties?.some((property) => property.name === 'collides' && property.value === true)) {
        solidTiles.add(tileset.firstgid + tile.id)
      }
    }
  }
  const grid = Array.from({ length: map.height }, () => Array<boolean>(map.width).fill(false))
  for (const layer of map.layers) {
    layer.data?.forEach((gid, index) => {
      if (solidTiles.has(gid)) grid[Math.floor(index / map.width)][index % map.width] = true
    })
  }
  return grid
}

// ช่องทั้งหมดที่เดินไปถึงได้จากช่องเริ่ม (เดิน 4 ทิศ)
function reachableFrom(grid: boolean[][], blocked: Set<string>, startX: number, startY: number): Set<string> {
  const seen = new Set<string>([key(startX, startY)])
  const queue: [number, number][] = [[startX, startY]]
  while (queue.length > 0) {
    const [x, y] = queue.shift()!
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (ny < 0 || ny >= grid.length || nx < 0 || nx >= grid[0].length) continue
      if (grid[ny][nx] || blocked.has(key(nx, ny)) || seen.has(key(nx, ny))) continue
      seen.add(key(nx, ny))
      queue.push([nx, ny])
    }
  }
  return seen
}

// ช่องที่พื้นที่สี่เหลี่ยม (พิกเซล) ครอบอยู่
function tilesOf(rect: { x: number; y: number; width: number; height: number }): [number, number][] {
  const tiles: [number, number][] = []
  const lastX = Math.floor((rect.x + Math.max(rect.width, 1) - 1) / TILE)
  const lastY = Math.floor((rect.y + Math.max(rect.height, 1) - 1) / TILE)
  for (let y = Math.floor(rect.y / TILE); y <= lastY; y++) {
    for (let x = Math.floor(rect.x / TILE); x <= lastX; x++) tiles.push([x, y])
  }
  return tiles
}

// ยืนติดกับช่องใดช่องหนึ่งได้หรือไม่ (ใช้กับสิ่งที่ต้องเดินไปยืนข้างๆ แล้วกดตรวจสอบ)
const canStandBeside = (reached: Set<string>, tiles: [number, number][]) =>
  tiles.some(([x, y]) =>
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reached.has(key(x + dx, y + dy))),
  )

describe('แผนที่จริงของเกม', () => {
  const everyMap = Object.entries(realMapObjects)
  const conversationIds = realDialogues.flatMap((file) => Object.keys(file.conversations))

  // แผนที่ช่วงท้ายเกมที่ออกด้วยเนื้อเรื่อง ไม่มีทางออกให้เดิน
  const STORY_EXIT_ONLY = ['other_core', 'underground', 'memory_night']

  it('ไฟล์แผนที่ตรงกับ Asset Manifest และทุกแผนที่มีชื่อแปล', () => {
    const manifestMaps = ASSETS.filter((asset) => asset.category === 'map').map((asset) => asset.id)
    expect(Object.keys(realMaps).sort()).toEqual([...manifestMaps].sort())
    for (const id of manifestMaps) {
      expect(tables.th[`map.${id}`], id).toBeTruthy()
      expect(tables.en[`map.${id}`], id).toBeTruthy()
    }
  })

  it('จุดเริ่มเกมใหม่อยู่ในแผนที่และจุดเกิดที่มีจริง', () => {
    const { mapId, spawnId } = realContent.newGame.location
    expect(getMapAsset(mapId)).toBeDefined()
    expect(realMapObjects[mapId].spawns[spawnId ?? '']).toBeDefined()
  })

  it('ทางออกทุกจุดชี้ไปแผนที่และจุดเกิดที่มีอยู่จริง', () => {
    for (const [mapId, objects] of everyMap) {
      if (!STORY_EXIT_ONLY.includes(mapId)) expect(objects.exits.length, mapId).toBeGreaterThan(0)
      for (const exit of objects.exits) {
        const where = `${mapId}.${exit.name}`
        if (exit.lockedDialogue) expect(conversationIds, where).toContain(exit.lockedDialogue)
        if (exit.targetMap === RETURN_TARGET) continue
        expect(realMapObjects[exit.targetMap], `${where} -> ${exit.targetMap}`).toBeDefined()
        expect(realMapObjects[exit.targetMap].spawns[exit.targetSpawn], where).toBeDefined()
      }
    }
  })

  it('ทางออกแบบกลับจากความทรงจำ มีเฉพาะในแผนที่ที่เป็นความทรงจำ', () => {
    const memoryMaps = realContent.memories.map((memory) => memory.mapId)
    for (const [mapId, objects] of everyMap) {
      const hasReturn = objects.exits.some((exit) => exit.targetMap === RETURN_TARGET)
      if (hasReturn) expect(memoryMaps, mapId).toContain(mapId)
    }
    for (const memory of realContent.memories) {
      expect(realMapObjects[memory.mapId]?.spawns[memory.spawnId], memory.id).toBeDefined()
      expect(getMapAsset(memory.mapId)?.distorted, memory.id).toBe(true)
    }
  })

  it('จุดเกิดทุกจุดอยู่นอกพื้นที่ทางออก (ไม่ถูกส่งกลับทันทีที่มาถึง)', () => {
    for (const [mapId, objects] of everyMap) {
      for (const spawn of Object.values(objects.spawns)) {
        const inside = objects.exits.filter(
          (exit) =>
            spawn.x >= exit.x &&
            spawn.x < exit.x + exit.width &&
            spawn.y >= exit.y &&
            spawn.y < exit.y + exit.height,
        )
        expect(inside, `${mapId}.${spawn.name}`).toEqual([])
      }
    }
  })

  it('วัตถุที่ตรวจสอบได้และตัวละครทุกตัวมีบทสนทนา', () => {
    for (const [mapId, objects] of everyMap) {
      for (const item of [...objects.interactables, ...objects.npcs]) {
        expect(conversationIds, `${mapId}.${item.name}`).toContain(item.dialogue)
      }
    }
  })

  it('ตัวละครทุกตัวใช้ภาพที่ลงทะเบียนเป็นตัวละครหรือวัตถุกีดขวาง', () => {
    for (const [mapId, objects] of everyMap) {
      for (const npc of objects.npcs) {
        expect(['character', 'prop'], `${mapId}.${npc.name}`).toContain(getAsset(npc.sprite)?.category)
      }
    }
  })

  it('เงื่อนไขในแผนที่อ้างถึงไอเทม ภารกิจ และปริศนาที่มีอยู่จริง', () => {
    // ยืมตัวตรวจข้อมูลเกม โดยใส่เงื่อนไขจากแผนที่เป็นเงื่อนไขของสมมติฐานชั่วคราว
    const conditions: Condition[] = everyMap.flatMap(([, objects]) => [
      ...objects.exits.flatMap((exit) => (exit.requires ? [exit.requires] : [])),
      ...objects.npcs.flatMap((npc) => (npc.visibleWhen ? [npc.visibleWhen] : [])),
    ])
    expect(conditions.length).toBeGreaterThan(0)

    const probe = {
      ...realContent,
      hypotheses: conditions.map((availableWhen, index) => ({
        id: `map_condition_${index}`,
        statement: 'x',
        supporting: ['x'],
        feedback: {},
        availableWhen,
      })),
    }
    expect(validateContent(probe, realDialogues)).toEqual([])
  })

  it('ปลายทางของ Effect แบบ travel และ leaveMemory ในบทสนทนาเป็นแผนที่และจุดเกิดที่มีจริง', () => {
    const targets = realDialogues.flatMap((file) =>
      Object.values(file.conversations).flatMap((conversation) =>
        Object.values(conversation.nodes).flatMap((node) =>
          [...(node.effects ?? []), ...(node.afterEffects ?? [])].flatMap((effect) => {
            if ('travel' in effect) return [effect.travel]
            if ('leaveMemory' in effect && effect.to) return [effect.to]
            return []
          }),
        ),
      ),
    )
    expect(targets.length).toBeGreaterThan(0)
    for (const target of targets) {
      expect(realMapObjects[target.mapId], target.mapId).toBeDefined()
      expect(realMapObjects[target.mapId].spawns[target.spawnId ?? ''], target.mapId).toBeDefined()
    }
  })

  it('จากทุกจุดเกิด เดินไปถึงวัตถุ ตัวละคร และทางออกทุกจุดของแผนที่ได้', () => {
    const unreachable: string[] = []

    for (const [mapId, objects] of everyMap) {
      const grid = solidGrid(realMaps[mapId])
      // ตัวละครที่อยู่ตลอดขวางทาง ; ตัวที่ปรากฏตามเงื่อนไข (เช่น ประตูที่เปิดได้) ถือว่าไม่ขวางเมื่อเนื้อเรื่องไปถึง
      const blocked = new Set(
        objects.npcs
          .filter((npc) => !npc.visibleWhen)
          .map((npc) => key(Math.floor(npc.x / TILE), Math.floor(npc.y / TILE))),
      )

      for (const spawn of Object.values(objects.spawns)) {
        const startX = Math.floor(spawn.x / TILE)
        const startY = Math.floor(spawn.y / TILE)
        const from = `${mapId} จากจุดเกิด ${spawn.name}`
        if (grid[startY][startX] || blocked.has(key(startX, startY))) {
          unreachable.push(`${from} : จุดเกิดอยู่ในสิ่งกีดขวาง`)
          continue
        }
        const reached = reachableFrom(grid, blocked, startX, startY)

        for (const target of objects.interactables) {
          if (!canStandBeside(reached, tilesOf(target))) unreachable.push(`${from} : วัตถุ ${target.name}`)
        }
        for (const npc of objects.npcs) {
          const tile: [number, number] = [Math.floor(npc.x / TILE), Math.floor(npc.y / TILE)]
          if (!canStandBeside(reached, [tile])) unreachable.push(`${from} : ตัวละคร ${npc.name}`)
        }
        for (const exit of objects.exits) {
          if (!tilesOf(exit).some(([x, y]) => reached.has(key(x, y)))) {
            unreachable.push(`${from} : ทางออก ${exit.name}`)
          }
        }
      }
    }

    expect(unreachable).toEqual([])
  })
})
