import { useCallback } from 'react'
import { translate, useLocalizationStore } from '../engine/localization/localizationStore'

export type Translate = (key: string, values?: Record<string, string | number>) => string

// คืนฟังก์ชันแปล Key เป็นข้อความตามภาษาปัจจุบัน เปลี่ยนภาษาแล้ว Component จะวาดใหม่เอง
export function useT(): Translate {
  const language = useLocalizationStore((state) => state.language)
  const tables = useLocalizationStore((state) => state.tables)
  return useCallback<Translate>(
    (key, values) => translate(key, language, tables, values),
    [language, tables],
  )
}
