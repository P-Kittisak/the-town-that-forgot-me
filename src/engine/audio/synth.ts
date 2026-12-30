// ชิ้นส่วนพื้นฐานสำหรับสังเคราะห์เสียง : โทน, เสียงซ่า และโน้ตดนตรี

export type ToneOptions = {
  type?: OscillatorType
  frequency: number
  // ความถี่ปลายทางถ้าต้องการให้เสียงไล่ระดับ
  frequencyEnd?: number
  // เวลาเริ่มนับจากตอนนี้ (วินาที)
  delay?: number
  duration: number
  gain: number
  attack?: number
}

export type NoiseOptions = {
  delay?: number
  duration: number
  gain: number
  filter: BiquadFilterType
  frequency: number
  frequencyEnd?: number
  attack?: number
}

// ซองเสียง : ดังขึ้นเร็ว แล้วค่อยๆ เงียบจนสุดช่วงเวลา
function envelope(ctx: AudioContext, start: number, duration: number, gain: number, attack: number) {
  const node = ctx.createGain()
  node.gain.setValueAtTime(0.0001, start)
  node.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), start + attack)
  node.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  return node
}

export function tone(ctx: AudioContext, destination: AudioNode, options: ToneOptions): void {
  const start = ctx.currentTime + (options.delay ?? 0)
  const oscillator = ctx.createOscillator()
  oscillator.type = options.type ?? 'sine'
  oscillator.frequency.setValueAtTime(options.frequency, start)
  if (options.frequencyEnd !== undefined) {
    oscillator.frequency.exponentialRampToValueAtTime(options.frequencyEnd, start + options.duration)
  }
  const gain = envelope(ctx, start, options.duration, options.gain, options.attack ?? 0.008)
  oscillator.connect(gain).connect(destination)
  oscillator.start(start)
  oscillator.stop(start + options.duration + 0.05)
}

let noiseBuffer: AudioBuffer | null = null

// เสียงซ่ายาว 2 วินาที ใช้ซ้ำทุกครั้ง
export function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noiseBuffer = buffer
  return buffer
}

export function noise(ctx: AudioContext, destination: AudioNode, options: NoiseOptions): void {
  const start = ctx.currentTime + (options.delay ?? 0)
  const source = ctx.createBufferSource()
  source.buffer = getNoiseBuffer(ctx)
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = options.filter
  filter.frequency.setValueAtTime(options.frequency, start)
  if (options.frequencyEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(options.frequencyEnd, start + options.duration)
  }
  const gain = envelope(ctx, start, options.duration, options.gain, options.attack ?? 0.005)
  source.connect(filter).connect(gain).connect(destination)
  source.start(start)
  source.stop(start + options.duration + 0.05)
}

// บันไดเสียงแบบญี่ปุ่น (In / Miyako-bushi) เริ่มที่ D
export const SCALE = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33]

// โน้ตดีดเสียงใส ค้างยาว ใช้เป็นดนตรีประกอบ
export function pluck(
  ctx: AudioContext,
  destination: AudioNode,
  frequency: number,
  gain: number,
  delay = 0,
): void {
  tone(ctx, destination, { type: 'triangle', frequency, duration: 2.6, gain, delay })
  tone(ctx, destination, { type: 'sine', frequency: frequency * 2, duration: 1.4, gain: gain * 0.35, delay })
}

// เสียงระฆัง : รวมโทนที่ความถี่ไม่ลงตัวกัน แต่ละโทนเงียบเร็วไม่เท่ากัน
export function bell(ctx: AudioContext, destination: AudioNode, gain: number, delay = 0): void {
  const base = 196
  const partials: [number, number, number][] = [
    [1, 1, 4.5],
    [2.0, 0.6, 3.2],
    [2.76, 0.4, 2.4],
    [5.4, 0.2, 1.2],
  ]
  for (const [ratio, level, duration] of partials) {
    tone(ctx, destination, { frequency: base * ratio, duration, gain: gain * level, delay, attack: 0.004 })
  }
}
