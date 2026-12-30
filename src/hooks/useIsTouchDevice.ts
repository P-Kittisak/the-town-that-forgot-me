import { useEffect, useState } from 'react'

const detect = () =>
  window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0

// true เมื่อเครื่องมีจอสัมผัส หรือผู้ใช้แตะจอครั้งแรก (เช่น โน้ตบุ๊กจอสัมผัส)
export function useIsTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState(detect)

  useEffect(() => {
    if (isTouch) return
    const onTouch = () => setIsTouch(true)
    window.addEventListener('touchstart', onTouch, { once: true, passive: true })
    return () => window.removeEventListener('touchstart', onTouch)
  }, [isTouch])

  return isTouch
}
