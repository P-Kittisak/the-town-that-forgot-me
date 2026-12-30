import type { AmbienceId } from './sounds'
import { bell, getNoiseBuffer, pluck, SCALE, tone } from './synth'

const FADE_SECONDS = 1.5

type Layer = {
  // ตั้งเวลาเล่นเสียงครั้งถัดไปแบบสุ่มช่วง ; หยุดเองเมื่อเสียงบรรยากาศถูกปิด
  every: (minSeconds: number, maxSeconds: number, play: () => void) => void
  ctx: AudioContext
  out: AudioNode
}

// เสียงลม : เสียงซ่าผ่านตัวกรองความถี่ต่ำ ดังเบาสลับกันช้าๆ
function wind(layer: Layer, level: number, cutoff: number) {
  const { ctx, out } = layer
  const source = ctx.createBufferSource()
  source.buffer = getNoiseBuffer(ctx)
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  const gain = ctx.createGain()
  gain.gain.value = level
  const sway = ctx.createOscillator()
  sway.frequency.value = 0.09
  const depth = ctx.createGain()
  depth.gain.value = level * 0.6
  sway.connect(depth).connect(gain.gain)
  source.connect(filter).connect(gain).connect(out)
  source.start()
  sway.start()
  return () => {
    source.stop()
    sway.stop()
  }
}

// เสียงครางของหลอดไฟและสายไฟ
function hum(layer: Layer, level: number) {
  const { ctx, out } = layer
  const stops = [50, 100].map((frequency, index) => {
    const oscillator = ctx.createOscillator()
    oscillator.frequency.value = frequency
    const gain = ctx.createGain()
    gain.gain.value = level / (index + 1)
    oscillator.connect(gain).connect(out)
    oscillator.start()
    return () => oscillator.stop()
  })
  return () => stops.forEach((stop) => stop())
}

// เสียงแมลงกลางคืน : เสียงแหลมสั้นๆ รัวเป็นชุด
function insects(layer: Layer) {
  layer.every(1.8, 5, () => {
    const pulses = 4 + Math.floor(Math.random() * 4)
    const frequency = 3800 + Math.random() * 900
    for (let i = 0; i < pulses; i++) {
      tone(layer.ctx, layer.out, { frequency, duration: 0.035, gain: 0.012, delay: i * 0.07 })
    }
  })
}

// ดนตรีประกอบ : โน้ตดีดห่างๆ เดินขึ้นลงทีละขั้นบนบันไดเสียงญี่ปุ่น ผ่านเสียงสะท้อน
function music(layer: Layer, octave: number, level: number, minGap: number, maxGap: number) {
  const { ctx, out } = layer
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.42
  const feedback = ctx.createGain()
  feedback.gain.value = 0.38
  const wet = ctx.createGain()
  wet.gain.value = 0.5
  delay.connect(feedback).connect(delay)
  delay.connect(wet).connect(out)

  let step = Math.floor(Math.random() * SCALE.length)
  layer.every(minGap, maxGap, () => {
    step = Math.min(SCALE.length - 1, Math.max(0, step + Math.floor(Math.random() * 3) - 1))
    const frequency = SCALE[step] * octave
    pluck(ctx, out, frequency, level)
    pluck(ctx, delay, frequency, level * 0.6)
    // บางครั้งตามด้วยโน้ตข้างเคียงอีกตัว
    if (Math.random() < 0.35) {
      const neighbor = SCALE[Math.max(0, step - 1)] * octave
      pluck(ctx, out, neighbor, level * 0.7, 0.5)
    }
  })
}

// โน้ตที่ค่อยๆ ดังขึ้นแล้วตัดหาย เหมือนเสียงที่เล่นย้อนกลับ เพี้ยนเล็กน้อยทุกครั้ง
function reversedNotes(layer: Layer, minGap: number, maxGap: number) {
  layer.every(minGap, maxGap, () => {
    const base = SCALE[Math.floor(Math.random() * SCALE.length)] * 0.5
    const detune = 1 + (Math.random() - 0.5) * 0.04
    tone(layer.ctx, layer.out, {
      type: 'triangle',
      frequency: base * detune,
      duration: 2.2,
      gain: 0.05,
      attack: 2.0,
    })
  })
}

// เสียงน้ำหยดในห้องใต้ดิน
function drips(layer: Layer) {
  layer.every(2.5, 7, () => {
    const frequency = 1400 + Math.random() * 700
    tone(layer.ctx, layer.out, { frequency, frequencyEnd: frequency * 0.6, duration: 0.12, gain: 0.03 })
  })
}

// เสียงนาฬิกาเดินในบ้านที่เงียบ
function clock(layer: Layer) {
  layer.every(1, 1, () => {
    tone(layer.ctx, layer.out, { type: 'square', frequency: 1900, duration: 0.02, gain: 0.008 })
  })
}

const BUILDERS: Record<Exclude<AmbienceId, 'none'>, (layer: Layer) => (() => void)[]> = {
  // ในบ้าน : เงียบ มีแต่เสียงนาฬิกาและลมเบาๆ ข้างนอก
  house: (layer) => {
    clock(layer)
    music(layer, 0.5, 0.035, 9, 15)
    return [wind(layer, 0.02, 220)]
  },
  // ห้องใต้ดิน : เสียงครางของเครื่องจักร น้ำหยด
  underground: (layer) => {
    drips(layer)
    return [hum(layer, 0.03), wind(layer, 0.025, 160)]
  },
  // ความทรงจำ : ลมแหลม โน้ตย้อนกลับ ไม่มีจังหวะ
  memory: (layer) => {
    reversedNotes(layer, 2.5, 6)
    return [wind(layer, 0.05, 1400), hum(layer, 0.008)]
  },
  // สถานีรถไฟ : ลม เสียงครางของไฟ และโน้ตต่ำห่างๆ
  station: (layer) => {
    music(layer, 0.5, 0.05, 6, 11)
    return [wind(layer, 0.05, 380), hum(layer, 0.012)]
  },
  // เมือง : ลมเบา แมลงกลางคืน และดนตรี
  town: (layer) => {
    insects(layer)
    music(layer, 1, 0.045, 4, 8)
    return [wind(layer, 0.035, 320)]
  },
  // วัด : ลมผ่านต้นไม้ ระฆังนานๆ ครั้ง และดนตรีช้า
  temple: (layer) => {
    layer.every(18, 34, () => bell(layer.ctx, layer.out, 0.07))
    music(layer, 0.5, 0.05, 7, 12)
    return [wind(layer, 0.06, 700)]
  },
}

// เริ่มเสียงบรรยากาศ คืนฟังก์ชันสำหรับหยุด (ค่อยๆ เบาลงแล้วตัดเสียง)
export function startAmbience(
  ctx: AudioContext,
  destination: AudioNode,
  id: Exclude<AmbienceId, 'none'>,
): () => void {
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, ctx.currentTime)
  out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + FADE_SECONDS)
  out.connect(destination)

  let stopped = false
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const every: Layer['every'] = (minSeconds, maxSeconds, play) => {
    const schedule = () => {
      const wait = minSeconds + Math.random() * (maxSeconds - minSeconds)
      const timer = setTimeout(() => {
        timers.delete(timer)
        if (stopped) return
        play()
        schedule()
      }, wait * 1000)
      timers.add(timer)
    }
    schedule()
  }

  const stops = BUILDERS[id]({ ctx, out, every })

  return () => {
    if (stopped) return
    stopped = true
    timers.forEach((timer) => clearTimeout(timer))
    out.gain.cancelScheduledValues(ctx.currentTime)
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), ctx.currentTime)
    out.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + FADE_SECONDS)
    setTimeout(() => {
      stops.forEach((stop) => stop())
      out.disconnect()
    }, FADE_SECONDS * 1000 + 100)
  }
}
