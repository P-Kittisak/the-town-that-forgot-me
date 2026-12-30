import { useEffect } from 'react'
import { useUiStore, type Toast } from '../../engine/ui/uiStore'
import { useT } from '../../hooks/useT'

const VISIBLE_MS = 3500

function ToastItem({ toast }: { toast: Toast }) {
  const t = useT()
  const dismissToast = useUiStore((state) => state.dismissToast)

  useEffect(() => {
    const timer = window.setTimeout(() => dismissToast(toast.id), VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [dismissToast, toast.id])

  // ค่าที่จะแทนในข้อความเป็น Key คำแปล จึงต้องแปลก่อน
  const values = Object.fromEntries(
    Object.entries(toast.values ?? {}).map(([name, key]) => [name, t(key)]),
  )

  return (
    <li
      data-testid="toast"
      className="rounded border border-neutral-500 bg-black/85 px-3 py-1 text-sm text-neutral-100"
    >
      {t(toast.text, values)}
    </li>
  )
}

// ข้อความแจ้งเตือนสั้นๆ เช่น ได้รับไอเทม ภารกิจคืบหน้า บันทึกเกมแล้ว
export function Toasts() {
  const toasts = useUiStore((state) => state.toasts)
  const cardShowing = useUiStore((state) => state.cardId !== null)

  // ระหว่างฉากเปิด / จบ Chapter ยังไม่แสดง : ข้อความจะเริ่มนับเวลาเมื่อผู้เล่นกลับมาเห็นจอเกม
  if (cardShowing) return null

  return (
    <ul aria-live="polite" className="flex flex-col items-center gap-1 px-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </ul>
  )
}
