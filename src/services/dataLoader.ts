import { parseAudioSettings, useAudioStore } from '../engine/audio/audioStore'
import { setContent } from '../engine/content/contentRegistry'
import { parseMetaProgress, useMetaStore } from '../engine/meta/metaStore'
import { validateContent } from '../engine/content/contentValidation'
import type {
  ChapterFile,
  GameContent,
  GameManifestFile,
  PuzzleFile,
  QuestFile,
} from '../engine/content/types'
import {
  isLanguage,
  LANGUAGES,
  useLocalizationStore,
  type StringTable,
} from '../engine/localization/localizationStore'
import { readSetting, writeSetting } from '../engine/save/saveService'
import { registerDialogueFile } from '../engine/story/dialogueRegistry'
import { isTouchSize, useTouchSettings } from '../engine/ui/touchSettings'
import { connectEngine } from '../engine/wiring'
import type { DialogueFile } from '../types/dialogue'

export const LANGUAGE_SETTING = 'language'
export const AUDIO_SETTING = 'audio'
export const META_SETTING = 'meta'
export const TOUCH_SIZE_SETTING = 'touchSize'

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${path}`)
  if (!response.ok) throw new Error(`โหลด ${path} ไม่สำเร็จ (${response.status})`)
  return (await response.json()) as T
}

async function loadLocalization(): Promise<void> {
  await Promise.all(
    LANGUAGES.map(async (language) => {
      const table = await fetchJson<StringTable>(`localization/${language}.json`)
      useLocalizationStore.getState().setTable(language, table)
    }),
  )
}

// โหลดข้อมูลเกมของทุก Chapter ที่ระบุใน game.json แล้วรวมเป็นชุดเดียว
async function loadContent(): Promise<void> {
  const manifest = await fetchJson<GameManifestFile>('game.json')

  const chapters = await Promise.all(
    manifest.chapters.map(async (chapter) => ({
      chapter: await fetchJson<ChapterFile>(`chapters/${chapter}.json`),
      quests: await fetchJson<QuestFile>(`quests/${chapter}.json`),
      puzzles: await fetchJson<PuzzleFile>(`puzzles/${chapter}.json`),
      dialogue: await fetchJson<DialogueFile>(`dialogues/${chapter}.json`),
    })),
  )

  const content: GameContent = {
    newGame: manifest.newGame,
    items: chapters.flatMap((entry) => entry.chapter.items),
    hypotheses: chapters.flatMap((entry) => entry.chapter.hypotheses),
    cards: chapters.flatMap((entry) => entry.chapter.cards ?? []),
    memories: chapters.flatMap((entry) => entry.chapter.memories ?? []),
    endings: manifest.endings ?? [],
    quests: chapters.flatMap((entry) => entry.quests.quests),
    puzzles: chapters.flatMap((entry) => entry.puzzles.puzzles),
  }
  const dialogues = chapters.map((entry) => entry.dialogue)

  const errors = validateContent(content, dialogues)
  if (errors.length > 0) throw new Error(`ข้อมูลเกมไม่ถูกต้อง:\n${errors.join('\n')}`)

  dialogues.forEach(registerDialogueFile)
  setContent(content)
}

// ใช้ภาษาและระดับเสียงที่ผู้เล่นเลือกไว้ครั้งก่อน ; อ่านไม่ได้ให้ใช้ค่าเริ่มต้นต่อไป
async function restoreSettings(): Promise<void> {
  try {
    const language = await readSetting(LANGUAGE_SETTING)
    if (isLanguage(language)) useLocalizationStore.getState().setLanguage(language)

    const audioSettings = parseAudioSettings(await readSetting(AUDIO_SETTING))
    if (audioSettings) {
      useAudioStore.getState().setVolume(audioSettings.volume)
      useAudioStore.getState().setMuted(audioSettings.muted)
    }

    const meta = parseMetaProgress(await readSetting(META_SETTING))
    if (meta) useMetaStore.getState().restore(meta)

    const touchSize = await readSetting(TOUCH_SIZE_SETTING)
    if (isTouchSize(touchSize)) useTouchSettings.getState().setSize(touchSize)
  } catch (error) {
    console.warn('อ่านการตั้งค่าไม่สำเร็จ', error)
  }
}

async function loadAll(): Promise<void> {
  await Promise.all([loadLocalization(), loadContent(), restoreSettings()])
  connectEngine()

  // จำฉากจบที่พบและจำนวนรอบที่วนกลับทุกครั้งที่เปลี่ยน
  useMetaStore.subscribe(({ endings, loops }) => {
    writeSetting(META_SETTING, { endings, loops }).catch((error: unknown) => {
      console.warn('บันทึกความคืบหน้าข้ามรอบไม่สำเร็จ', error)
    })
  })
}

let pending: Promise<void> | null = null

// โหลดข้อมูลเกมและคำแปลครั้งเดียว เรียกซ้ำได้ผลเดิม
export function loadGameData(): Promise<void> {
  pending ??= loadAll().catch((error: unknown) => {
    pending = null
    throw error
  })
  return pending
}
