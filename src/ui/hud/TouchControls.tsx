import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { TOUCH_LAYOUT, useTouchSettings } from '../../engine/ui/touchSettings'
import { virtualInput } from '../../game/systems/virtualInput'
import { useT } from '../../hooks/useT'

type JoystickProps = {
  // เส้นผ่านศูนย์กลางของฐานจอย และระยะที่ก้านจอยขยับได้จากจุดกลาง (พิกเซลบนจอ)
  size: number
  reach: number
}

function Joystick({ size, reach }: JoystickProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const center = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => () => virtualInput.clearMove(), [])

  const track = (event: PointerEvent<HTMLDivElement>) => {
    if (!center.current) return
    let dx = event.clientX - center.current.x
    let dy = event.clientY - center.current.y
    const length = Math.hypot(dx, dy)
    if (length > reach) {
      dx = (dx / length) * reach
      dy = (dy / length) * reach
    }
    setKnob({ x: dx, y: dy })
    virtualInput.setMove(dx / reach, dy / reach)
  }

  const start = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const box = event.currentTarget.getBoundingClientRect()
    center.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    track(event)
  }

  const release = () => {
    center.current = null
    setKnob({ x: 0, y: 0 })
    virtualInput.clearMove()
  }

  return (
    <div
      data-testid="touch-joystick"
      onPointerDown={start}
      onPointerMove={track}
      onPointerUp={release}
      onPointerCancel={release}
      style={{ width: size, height: size }}
      className="pointer-events-auto relative touch-none rounded-full border-2 border-white/30 bg-white/10"
    >
      <div
        className="absolute top-1/2 left-1/2 rounded-full bg-white/40"
        style={{
          width: size * 0.42,
          height: size * 0.42,
          transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
        }}
      />
    </div>
  )
}

function InteractButton({ size }: { size: number }) {
  const t = useT()
  return (
    <button
      type="button"
      data-testid="touch-interact"
      onPointerDown={() => virtualInput.pressInteract()}
      style={{ width: size, height: size }}
      className="pointer-events-auto touch-none rounded-full border-2 border-white/40 bg-white/15 text-sm font-bold text-white select-none active:bg-white/35"
    >
      {t('ui.interact')}
    </button>
  )
}

export function TouchControls() {
  const size = useTouchSettings((state) => state.size)
  const layout = TOUCH_LAYOUT[size]

  return (
    <div data-testid="touch-controls" data-size={size} className="flex items-end justify-between px-5 pb-5">
      <Joystick size={layout.stick} reach={layout.reach} />
      <InteractButton size={layout.button} />
    </div>
  )
}
