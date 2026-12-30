import { create } from 'zustand'

export const LANGUAGES = ['th', 'en'] as const
export type Language = (typeof LANGUAGES)[number]
export type StringTable = Record<string, string>

type LocalizationState = {
  language: Language
  tables: Record<Language, StringTable>
  setLanguage: (language: Language) => void
  setTable: (language: Language, table: StringTable) => void
}

export const useLocalizationStore = create<LocalizationState>((set) => ({
  language: 'th',
  tables: { th: {}, en: {} },
  setLanguage: (language) => set({ language }),
  setTable: (language, table) =>
    set((state) => ({ tables: { ...state.tables, [language]: table } })),
}))

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.includes(value as Language)

// หา Key ไม่เจอให้คืน Key เดิม จะได้เห็นบนจอว่าข้อความไหนยังไม่ได้แปล
// values แทนที่ {ชื่อ} ในข้อความ เช่น "ได้รับ : {item}"
export function translate(
  key: string,
  language: Language,
  tables: Record<Language, StringTable>,
  values?: Record<string, string | number>,
): string {
  const text = tables[language][key] ?? key
  if (!values) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  )
}
