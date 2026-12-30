// ที่เก็บ Save และการตั้งค่า แยกเป็น Interface เพื่อให้เปลี่ยนที่เก็บได้
// (IndexedDB ในเครื่อง, หน่วยความจำสำหรับ Test, Cloud ในอนาคต) โดยไม่ต้องแก้ระบบ Save

export interface SaveStorage {
  // คืนข้อมูลดิบของทุกช่องที่มี Save
  readAll(): Promise<Record<string, unknown>>
  read(slotId: string): Promise<unknown>
  write(slotId: string, data: unknown): Promise<void>
  remove(slotId: string): Promise<void>
  getSetting(key: string): Promise<unknown>
  setSetting(key: string, value: unknown): Promise<void>
}

export class MemorySaveStorage implements SaveStorage {
  private readonly saves = new Map<string, unknown>()
  private readonly settings = new Map<string, unknown>()

  async readAll() {
    return Object.fromEntries(this.saves)
  }

  async read(slotId: string) {
    return this.saves.get(slotId)
  }

  async write(slotId: string, data: unknown) {
    // เก็บสำเนา เหมือนที่เก็บจริงซึ่งไม่ได้ถือ Object ตัวเดียวกับเกม
    this.saves.set(slotId, structuredClone(data))
  }

  async remove(slotId: string) {
    this.saves.delete(slotId)
  }

  async getSetting(key: string) {
    return this.settings.get(key)
  }

  async setSetting(key: string, value: unknown) {
    this.settings.set(key, value)
  }
}

const DB_NAME = 'the-town-that-forgot-me'
const DB_VERSION = 1
const SAVES = 'saves'
const SETTINGS = 'settings'

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB ทำงานไม่สำเร็จ'))
  })

export class IndexedDbSaveStorage implements SaveStorage {
  private database: Promise<IDBDatabase> | null = null

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(SAVES)) db.createObjectStore(SAVES)
        if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        this.database = null
        reject(request.error ?? new Error('เปิด IndexedDB ไม่สำเร็จ'))
      }
    })
    return this.database
  }

  private async store(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const db = await this.open()
    return db.transaction(name, mode).objectStore(name)
  }

  async readAll() {
    const store = await this.store(SAVES, 'readonly')
    const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll())])
    const result: Record<string, unknown> = {}
    keys.forEach((key, index) => {
      result[String(key)] = values[index]
    })
    return result
  }

  async read(slotId: string) {
    return done((await this.store(SAVES, 'readonly')).get(slotId))
  }

  async write(slotId: string, data: unknown) {
    await done((await this.store(SAVES, 'readwrite')).put(data, slotId))
  }

  async remove(slotId: string) {
    await done((await this.store(SAVES, 'readwrite')).delete(slotId))
  }

  async getSetting(key: string) {
    return done((await this.store(SETTINGS, 'readonly')).get(key))
  }

  async setSetting(key: string, value: unknown) {
    await done((await this.store(SETTINGS, 'readwrite')).put(value, key))
  }
}
