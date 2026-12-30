import { startAmbience } from './ambience'
import { SOUND_PLAYERS } from './effects'
import { volumeToGain, type AmbienceId, type SoundId } from './sounds'

const AMBIENCE_LEVEL = 0.7
const LOG_LIMIT = 200

// ตัวเล่นเสียงของเกม : สร้าง AudioContext เมื่อผู้เล่นกดครั้งแรก (Browser ไม่ให้เล่นเสียงก่อนนั้น)
// ถ้า Browser ไม่มี Web Audio ทุกคำสั่งจะไม่ทำอะไร เกมยังเล่นได้ตามปกติ
class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private ambienceBus: GainNode | null = null
  private stopAmbience: (() => void) | null = null
  private ambience: AmbienceId = 'none'
  private volume = 0.7
  private muted = false

  // บันทึกเสียงที่สั่งเล่น ใช้ตรวจใน Test ("sfx:<id>" และ "ambience:<id>")
  readonly log: string[] = []

  get state(): AudioContextState | 'unavailable' {
    return this.ctx?.state ?? 'unavailable'
  }

  get currentAmbience(): AmbienceId {
    return this.ambience
  }

  // เรียกจากการกดของผู้เล่น เพื่อเปิดใช้เสียง
  unlock(): void {
    if (!this.ctx) {
      const AudioContextClass = findAudioContext()
      if (!AudioContextClass) return
      try {
        this.ctx = new AudioContextClass()
      } catch (error) {
        console.warn('เปิดระบบเสียงไม่สำเร็จ', error)
        return
      }
      this.master = this.ctx.createGain()
      this.master.gain.value = volumeToGain(this.volume, this.muted)
      this.master.connect(this.ctx.destination)
      this.ambienceBus = this.ctx.createGain()
      this.ambienceBus.gain.value = AMBIENCE_LEVEL
      this.ambienceBus.connect(this.master)
      this.restartAmbience()
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  // พักหรือเล่นเสียงต่อทั้งระบบ (ใช้ตอนแท็บถูกซ่อน)
  setSuspended(suspended: boolean): void {
    if (!this.ctx) return
    if (suspended && this.ctx.state === 'running') void this.ctx.suspend()
    if (!suspended && this.ctx.state === 'suspended') void this.ctx.resume()
  }

  setLevel(volume: number, muted: boolean): void {
    this.volume = volume
    this.muted = muted
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(volumeToGain(volume, muted), this.ctx.currentTime, 0.03)
    }
  }

  play(id: SoundId): void {
    this.record(`sfx:${id}`)
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return
    SOUND_PLAYERS[id](this.ctx, this.master)
  }

  setAmbience(id: AmbienceId): void {
    if (id === this.ambience) return
    this.ambience = id
    this.record(`ambience:${id}`)
    this.restartAmbience()
  }

  private restartAmbience(): void {
    this.stopAmbience?.()
    this.stopAmbience = null
    if (!this.ctx || !this.ambienceBus || this.ambience === 'none') return
    this.stopAmbience = startAmbience(this.ctx, this.ambienceBus, this.ambience)
  }

  // เสียงเดิมที่เล่นติดกัน (เช่น ฝีเท้า) บันทึกครั้งเดียว บันทึกจะได้ไม่ถูกเสียงซ้ำๆ ดันออก
  private record(entry: string): void {
    if (this.log[this.log.length - 1] === entry) return
    this.log.push(entry)
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT)
  }
}

// Safari รุ่นเก่าใช้ชื่อ webkitAudioContext ; ไม่มี Web Audio เลยคืน null
function findAudioContext(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  const legacy = (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  return window.AudioContext ?? legacy ?? null
}

export const audio = new AudioEngine()
