import type { SoundId } from './sounds'
import { bell, noise, tone } from './synth'

type Player = (ctx: AudioContext, destination: AudioNode) => void

// โทรศัพท์สาธารณะดัง 2 ครั้ง : โทนคู่ที่สั่นด้วยความถี่ต่ำ
function phoneRing(ctx: AudioContext, destination: AudioNode) {
  for (const delay of [0, 1.1]) {
    const start = ctx.currentTime + delay
    const duration = 0.8
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.09, start + 0.02)
    gain.gain.setValueAtTime(0.09, start + duration - 0.05)
    gain.gain.linearRampToValueAtTime(0, start + duration)

    const tremolo = ctx.createOscillator()
    tremolo.frequency.value = 22
    const depth = ctx.createGain()
    depth.gain.value = 0.07
    tremolo.connect(depth).connect(gain.gain)

    for (const frequency of [1320, 1650]) {
      const oscillator = ctx.createOscillator()
      oscillator.type = 'triangle'
      oscillator.frequency.value = frequency
      oscillator.connect(gain)
      oscillator.start(start)
      oscillator.stop(start + duration + 0.05)
    }
    gain.connect(destination)
    tremolo.start(start)
    tremolo.stop(start + duration + 0.05)
  }
}

// รถไฟออกจากสถานี : เสียงครางต่ำดังขึ้นแล้วห่างออกไป กับเสียงล้อกระทบรางที่ถี่ขึ้นเรื่อยๆ
function trainDeparture(ctx: AudioContext, destination: AudioNode) {
  noise(ctx, destination, {
    duration: 5,
    gain: 0.22,
    filter: 'lowpass',
    frequency: 90,
    frequencyEnd: 420,
    attack: 1.6,
  })
  let time = 0.3
  let gap = 0.55
  while (time < 4.4) {
    const fade = 1 - time / 5
    noise(ctx, destination, {
      delay: time,
      duration: 0.07,
      gain: 0.12 * fade,
      filter: 'bandpass',
      frequency: 900,
    })
    noise(ctx, destination, {
      delay: time + 0.11,
      duration: 0.07,
      gain: 0.09 * fade,
      filter: 'bandpass',
      frequency: 700,
    })
    time += gap
    gap = Math.max(0.2, gap * 0.9)
  }
}

export const SOUND_PLAYERS: Record<SoundId, Player> = {
  blip: (ctx, out) => tone(ctx, out, { type: 'square', frequency: 620, duration: 0.045, gain: 0.03 }),
  open: (ctx, out) =>
    tone(ctx, out, { type: 'triangle', frequency: 420, frequencyEnd: 640, duration: 0.09, gain: 0.07 }),
  close: (ctx, out) =>
    tone(ctx, out, { type: 'triangle', frequency: 640, frequencyEnd: 420, duration: 0.09, gain: 0.07 }),
  item: (ctx, out) => {
    tone(ctx, out, { type: 'triangle', frequency: 784, duration: 0.16, gain: 0.1 })
    tone(ctx, out, { type: 'triangle', frequency: 1175, duration: 0.3, gain: 0.1, delay: 0.09 })
  },
  objective: (ctx, out) => {
    tone(ctx, out, { frequency: 880, duration: 0.14, gain: 0.08 })
    tone(ctx, out, { frequency: 1175, duration: 0.3, gain: 0.08, delay: 0.1 })
  },
  quest: (ctx, out) => {
    ;[587.33, 784, 880, 1174.66].forEach((frequency, index) =>
      tone(ctx, out, { type: 'triangle', frequency, duration: 0.7, gain: 0.09, delay: index * 0.12 }),
    )
  },
  solve: (ctx, out) => {
    noise(ctx, out, { duration: 0.06, gain: 0.18, filter: 'bandpass', frequency: 1800 })
    tone(ctx, out, { frequency: 880, duration: 0.5, gain: 0.08, delay: 0.08 })
    tone(ctx, out, { frequency: 1320, duration: 0.7, gain: 0.07, delay: 0.2 })
  },
  fail: (ctx, out) =>
    tone(ctx, out, { type: 'sawtooth', frequency: 150, frequencyEnd: 85, duration: 0.28, gain: 0.07 }),
  save: (ctx, out) => {
    tone(ctx, out, { frequency: 523.25, duration: 0.18, gain: 0.07 })
    tone(ctx, out, { frequency: 392, duration: 0.3, gain: 0.07, delay: 0.1 })
  },
  card: (ctx, out) => {
    tone(ctx, out, { frequency: 73.4, duration: 1.8, gain: 0.3, attack: 0.02 })
    noise(ctx, out, { duration: 1.4, gain: 0.05, filter: 'lowpass', frequency: 600, attack: 0.5 })
    bell(ctx, out, 0.07, 0.35)
  },
  step: (ctx, out) =>
    noise(ctx, out, { duration: 0.04, gain: 0.035, filter: 'bandpass', frequency: 320 }),
  door: (ctx, out) =>
    noise(ctx, out, {
      duration: 0.3,
      gain: 0.07,
      filter: 'lowpass',
      frequency: 900,
      frequencyEnd: 180,
      attack: 0.05,
    }),
  phone: phoneRing,
  train: trainDeparture,
  bell: (ctx, out) => bell(ctx, out, 0.16),
  // เสียงไล่ระดับขึ้นแล้วหายวับ เหมือนถูกดูดเข้าไป
  memory: (ctx, out) => {
    tone(ctx, out, { frequency: 110, frequencyEnd: 880, duration: 0.9, gain: 0.1, attack: 0.6 })
    tone(ctx, out, { type: 'triangle', frequency: 116, frequencyEnd: 930, duration: 0.9, gain: 0.06, attack: 0.6 })
    noise(ctx, out, { duration: 0.9, gain: 0.05, filter: 'bandpass', frequency: 400, frequencyEnd: 3000, attack: 0.7 })
  },
}
