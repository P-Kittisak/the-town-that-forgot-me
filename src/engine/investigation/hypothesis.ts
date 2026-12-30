import type { HypothesisDef } from '../content/types'
import type { Verdict } from '../state/types'

// จำนวนหลักฐานสูงสุดที่ใช้ประกอบสมมติฐาน 1 ข้อ
export const MAX_SELECTED_EVIDENCE = 3

// ตัดสินสมมติฐานจากหลักฐานที่ผู้เล่นเลือกมาประกอบ
// ผลบอกเพียงว่าหลักฐานรองรับแค่ไหน ไม่ได้บอกว่าสมมติฐานนั้นคือความจริงของเรื่อง
export function evaluateHypothesis(
  hypothesis: HypothesisDef,
  selectedEvidence: readonly string[],
): Verdict {
  if (selectedEvidence.some((id) => hypothesis.contradicting?.includes(id))) return 'contradicted'

  const hits = hypothesis.supporting.filter((id) => selectedEvidence.includes(id)).length
  if (hits === 0) return 'unsupported'
  return hits === hypothesis.supporting.length ? 'supported' : 'plausible'
}
