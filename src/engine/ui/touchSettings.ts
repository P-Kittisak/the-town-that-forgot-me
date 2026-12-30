import { create } from 'zustand'

export const TOUCH_SIZES = ['small', 'medium', 'large'] as const
export type TouchSize = (typeof TOUCH_SIZES)[number]

// ขนาดของปุ่มบนจอสัมผัส (พิกเซลบนจอ) : เส้นผ่านศูนย์กลางของจอย, ระยะที่ก้านจอยขยับได้, เส้นผ่านศูนย์กลางของปุ่มตรวจสอบ
export const TOUCH_LAYOUT: Record<TouchSize, { stick: number; reach: number; button: number }> = {
  small: { stick: 92, reach: 36, button: 68 },
  medium: { stick: 112, reach: 44, button: 80 },
  large: { stick: 140, reach: 56, button: 100 },
}

type TouchSettings = {
  size: TouchSize
  setSize: (size: TouchSize) => void
}

export const useTouchSettings = create<TouchSettings>((set) => ({
  size: 'medium',
  setSize: (size) => set({ size }),
}))

export const isTouchSize = (value: unknown): value is TouchSize =>
  TOUCH_SIZES.includes(value as TouchSize)
