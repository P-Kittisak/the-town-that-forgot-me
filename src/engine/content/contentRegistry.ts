import type {
  CardDef,
  EndingDef,
  GameContent,
  HypothesisDef,
  ItemDef,
  MemoryDef,
  PuzzleDef,
  QuestDef,
} from './types'

const EMPTY: GameContent = {
  newGame: { location: { mapId: '' }, effects: [] },
  items: [],
  quests: [],
  puzzles: [],
  hypotheses: [],
  cards: [],
  memories: [],
  endings: [],
}

let content: GameContent = EMPTY

export function setContent(next: GameContent): void {
  content = next
}

export function getContent(): GameContent {
  return content
}

const byId = <T extends { id: string }>(list: T[], id: string) => list.find((entry) => entry.id === id)

export const getItem = (id: string): ItemDef | undefined => byId(content.items, id)
export const getQuest = (id: string): QuestDef | undefined => byId(content.quests, id)
export const getPuzzle = (id: string): PuzzleDef | undefined => byId(content.puzzles, id)
export const getHypothesis = (id: string): HypothesisDef | undefined =>
  byId(content.hypotheses, id)
export const getCard = (id: string): CardDef | undefined => byId(content.cards, id)
export const getMemory = (id: string): MemoryDef | undefined => byId(content.memories, id)
export const getEnding = (id: string): EndingDef | undefined => byId(content.endings, id)
