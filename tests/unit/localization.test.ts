import { beforeEach, describe, expect, it } from 'vitest'
import { translate, useLocalizationStore } from '../../src/engine/localization/localizationStore'

const store = () => useLocalizationStore.getState()

describe('localizationStore', () => {
  beforeEach(() => {
    store().setLanguage('th')
    store().setTable('th', { greeting: 'สวัสดี' })
    store().setTable('en', { greeting: 'Hello' })
  })

  it('เริ่มต้นเป็นภาษาไทย', () => {
    expect(translate('greeting', store().language, store().tables)).toBe('สวัสดี')
  })

  it('เปลี่ยนภาษาแล้วได้ข้อความของภาษาใหม่ทันที', () => {
    store().setLanguage('en')
    expect(translate('greeting', store().language, store().tables)).toBe('Hello')
  })

  it('Key ที่ไม่มีคำแปล คืน Key เดิม', () => {
    expect(translate('missing.key', 'th', store().tables)).toBe('missing.key')
  })
})
