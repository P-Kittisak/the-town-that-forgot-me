import { describe, expect, it } from 'vitest'
import type { Condition, Effect } from '../../src/engine/state/types'
import type { Conversation } from '../../src/types/dialogue'
import { realContent, realDialogues, realMapObjects, tables } from './realContent'

// ตรวจความครบถ้วนของข้อมูลเกมแบบไม่ต้องเล่น : หาของที่ถูกเขียนไว้แต่เกมไปไม่ถึง
// และของที่ถูกอ้างถึงแต่ไม่มีที่มา (มักเกิดจากพิมพ์ชื่อผิด)

const conversations: [string, Conversation][] = realDialogues.flatMap((file) =>
  Object.entries(file.conversations),
)
const maps = Object.values(realMapObjects)

// ---------- Effect ทั้งหมดในเกม ----------
const effects: Effect[] = [
  ...realContent.newGame.effects,
  ...realContent.quests.flatMap((quest) => quest.onComplete ?? []),
  ...realContent.puzzles.flatMap((puzzle) => puzzle.onSolve),
  ...realContent.cards.flatMap((card) => card.onDismiss ?? []),
  ...conversations.flatMap(([, conversation]) =>
    Object.values(conversation.nodes).flatMap((node) => [
      ...(node.effects ?? []),
      ...(node.afterEffects ?? []),
      ...(node.choices ?? []).flatMap((choice) => choice.effects ?? []),
    ]),
  ),
]

// ---------- เงื่อนไขทั้งหมดในเกม ----------
const conditions: Condition[] = [
  ...realContent.quests.flatMap((quest) =>
    quest.objectives.flatMap((objective) => [objective.completeWhen, objective.visibleWhen]),
  ),
  ...realContent.hypotheses.map((hypothesis) => hypothesis.availableWhen),
  ...realContent.endings.map((ending) => ending.requires),
  ...maps.flatMap((objects) => [
    ...objects.exits.map((exit) => exit.requires),
    ...objects.npcs.map((npc) => npc.visibleWhen),
  ]),
  ...conversations.flatMap(([, conversation]) => [
    ...(Array.isArray(conversation.start) ? conversation.start.map((rule) => rule.if) : []),
    ...Object.values(conversation.nodes).flatMap((node) => [
      ...(Array.isArray(node.next) ? node.next.map((rule) => rule.if) : []),
      ...(node.choices ?? []).map((choice) => choice.if),
    ]),
  ]),
].filter((condition): condition is Condition => condition !== undefined)

// แตกเงื่อนไขที่ซ้อนกันออกเป็นเงื่อนไขย่อยทั้งหมด
function flatten(condition: Condition): Condition[] {
  if ('not' in condition) return flatten(condition.not)
  if ('all' in condition) return condition.all.flatMap(flatten)
  if ('any' in condition) return condition.any.flatMap(flatten)
  return [condition]
}
const leafConditions = conditions.flatMap(flatten)

const effectValues = <K extends string>(key: K): string[] =>
  effects.flatMap((effect) => (key in effect ? [String((effect as Record<string, unknown>)[key])] : []))

describe('ทุกอย่างที่เขียนไว้ เกมไปถึงได้', () => {
  it('บทสนทนาทุกชุดถูกเรียกจากแผนที่ ทางออก หรือ Effect', () => {
    const used = new Set([
      ...maps.flatMap((objects) => [
        ...objects.interactables.map((item) => item.dialogue),
        ...objects.npcs.map((npc) => npc.dialogue),
        ...objects.exits.flatMap((exit) => (exit.lockedDialogue ? [exit.lockedDialogue] : [])),
      ]),
      ...effectValues('startDialogue'),
    ])
    expect(conversations.map(([id]) => id).filter((id) => !used.has(id))).toEqual([])
  })

  it('ทุกบรรทัดของบทสนทนาไปถึงได้จากจุดเริ่ม', () => {
    const orphans: string[] = []
    for (const [id, conversation] of conversations) {
      const reached = new Set<string>()
      const queue = Array.isArray(conversation.start)
        ? conversation.start.map((rule) => rule.node)
        : [conversation.start]
      while (queue.length > 0) {
        const nodeId = queue.pop()!
        if (reached.has(nodeId) || !conversation.nodes[nodeId]) continue
        reached.add(nodeId)
        const node = conversation.nodes[nodeId]
        const next = Array.isArray(node.next) ? node.next.map((rule) => rule.node) : [node.next]
        for (const target of [...next, ...(node.choices ?? []).map((choice) => choice.next)]) {
          if (target) queue.push(target)
        }
      }
      for (const nodeId of Object.keys(conversation.nodes)) {
        if (!reached.has(nodeId)) orphans.push(`${id}.${nodeId}`)
      }
    }
    expect(orphans).toEqual([])
  })

  it('ไอเทมทุกชิ้นมีทางได้มา', () => {
    const given = new Set(effectValues('giveItem'))
    expect(realContent.items.map((item) => item.id).filter((id) => !given.has(id))).toEqual([])
  })

  it('ภารกิจ ปริศนา ฉาก และความทรงจำทุกรายการถูกเริ่มจาก Effect', () => {
    const started = new Set(effectValues('startQuest'))
    const opened = new Set(effectValues('openPuzzle'))
    const shown = new Set([...effectValues('showCard'), ...realContent.endings.map((ending) => ending.card)])
    const entered = new Set(effectValues('enterMemory'))

    expect(realContent.quests.map((quest) => quest.id).filter((id) => !started.has(id))).toEqual([])
    expect(realContent.puzzles.map((puzzle) => puzzle.id).filter((id) => !opened.has(id))).toEqual([])
    expect(realContent.cards.map((card) => card.id).filter((id) => !shown.has(id))).toEqual([])
    expect(realContent.memories.map((memory) => memory.id).filter((id) => !entered.has(id))).toEqual([])
  })

  it('แผนที่ทุกแห่งมีทางเข้า : จุดเริ่มเกม, ทางออกของแผนที่อื่น, ความทรงจำ หรือ Effect', () => {
    const entrances = new Set([
      realContent.newGame.location.mapId,
      ...maps.flatMap((objects) => objects.exits.map((exit) => exit.targetMap)),
      ...realContent.memories.map((memory) => memory.mapId),
      ...effects.flatMap((effect) => {
        if ('travel' in effect) return [effect.travel.mapId]
        if ('leaveMemory' in effect && effect.to) return [effect.to.mapId]
        return []
      }),
    ])
    expect(Object.keys(realMapObjects).filter((id) => !entrances.has(id))).toEqual([])
  })
})

describe('ทุกอย่างที่ถูกอ้างถึง มีที่มา', () => {
  it('Flag ทุกตัวที่เงื่อนไขอ่าน ถูกตั้งค่าจากที่ใดที่หนึ่ง', () => {
    const written = new Set([...effectValues('setFlag'), ...effectValues('addFlag')])
    // Flag ที่ตัวเกมตั้งเอง ไม่ได้มาจากไฟล์ข้อมูล
    const automatic = (name: string) =>
      name.startsWith('visited.') || name === 'ending.reached' || name === 'loop.count'

    const read = leafConditions.flatMap((condition) => ('flag' in condition ? [condition.flag] : []))
    const unknown = [...new Set(read)].filter((name) => !written.has(name) && !automatic(name))
    // "never" ใช้กับทางออกที่ตั้งใจให้เดินผ่านไม่ได้ (บทสนทนาเป็นตัวพาไป)
    expect(unknown).toEqual(['never'])
  })

  it('Flag visited ที่ถูกอ่าน เป็นของแผนที่ที่มีจริง', () => {
    const visited = leafConditions.flatMap((condition) =>
      'flag' in condition && condition.flag.startsWith('visited.') ? [condition.flag.slice(8)] : [],
    )
    expect(visited.filter((mapId) => !realMapObjects[mapId])).toEqual([])
  })

  it('ไอเทมที่เงื่อนไข ปริศนา และสมมติฐานอ้างถึง มีอยู่จริง', () => {
    const itemIds = new Set(realContent.items.map((item) => item.id))
    // หลักฐานของเนื้อหาที่ยังไม่ได้เขียน : สมมติฐานอ้างได้ แต่จะยืนยันไม่ได้จนกว่าจะมี
    const future = ['yui_diary']

    const referenced = [
      ...leafConditions.flatMap((condition) => ('hasItem' in condition ? [condition.hasItem] : [])),
      ...realContent.puzzles.flatMap((puzzle) => puzzle.clues),
      ...realContent.hypotheses.flatMap((hypothesis) => [
        ...hypothesis.supporting,
        ...(hypothesis.contradicting ?? []),
      ]),
    ]
    const missing = [...new Set(referenced)].filter((id) => !itemIds.has(id))
    expect(missing).toEqual(future)
  })

  it('หลักฐานของสมมติฐานเป็นไอเทมหมวดหลักฐาน (หมวดอื่นเลือกบนกระดานสืบสวนไม่ได้)', () => {
    const category = new Map(realContent.items.map((item) => [item.id, item.category]))
    const wrong = realContent.hypotheses.flatMap((hypothesis) =>
      [...hypothesis.supporting, ...(hypothesis.contradicting ?? [])]
        .filter((id) => category.has(id) && category.get(id) !== 'evidence')
        .map((id) => `${hypothesis.id} : ${id}`),
    )
    expect(wrong).toEqual([])
  })
})

describe('คำแปล', () => {
  const sources = import.meta.glob('../../src/**/*.{ts,tsx}', {
    eager: true,
    query: '?raw',
    import: 'default',
  }) as Record<string, string>
  const code = Object.values(sources).join('\n')
  const data = JSON.stringify([realContent, realDialogues])

  // Key ที่โค้ดประกอบขึ้นตอนทำงาน จึงค้นหาแบบตรงตัวไม่เจอ
  const DYNAMIC_PREFIXES = [
    'ui.inventory.category.',
    'ui.board.verdict.',
    'hypothesis.generic.',
    'map.',
    'ui.journal.tab.',
    'ui.menu.size.',
  ]

  it('ไม่มีข้อความแปลที่ไม่ได้ใช้', () => {
    const unused = Object.keys(tables.th).filter((key) => {
      if (DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix))) return false
      return !code.includes(`'${key}'`) && !data.includes(`"${key}"`)
    })
    expect(unused).toEqual([])
  })

  it('ข้อความแปลทุกข้อไม่ว่าง และคงตัวแปร {ชื่อ} ไว้ตรงกันทั้งสองภาษา', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join()
    const problems = Object.keys(tables.th).filter(
      (key) =>
        !tables.th[key].trim() ||
        !tables.en[key]?.trim() ||
        placeholders(tables.th[key]) !== placeholders(tables.en[key]),
    )
    expect(problems).toEqual([])
  })
})
