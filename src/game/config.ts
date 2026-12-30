// ความละเอียดฐานของฉาก (16:9) แล้วขยายให้พอดีจอด้วย Scale.FIT
export const GAME_WIDTH = 480
export const GAME_HEIGHT = 270

export const TILE_SIZE = 16

// ความเร็วเดินของผู้เล่น (พิกเซลต่อวินาที)
export const PLAYER_SPEED = 70

// ระยะไกลสุดจากจุดตรงหน้าผู้เล่นถึงวัตถุที่ยังกดตรวจสอบได้ (พิกเซล)
export const INTERACT_RANGE = 12
export const INTERACT_REACH = 6

export const SCENE_FADE_MS = 250

// ช่วงเวลาที่นำเวลาเล่นไปบวกเข้าสถานะเกม (มิลลิวินาที)
// ตั้งห่างไว้ เพราะทุกครั้งที่สถานะเกมเปลี่ยน UI ที่แสดงสถานะจะวาดใหม่ ; ก่อนบันทึกจะบวกให้ครบเสมอ
export const PLAY_TIME_FLUSH_MS = 30_000

// ระยะเวลาระหว่างเสียงฝีเท้าตอนเดิน (มิลลิวินาที)
export const FOOTSTEP_INTERVAL_MS = 330

// ภาพของพื้นที่ความทรงจำ : สีและความทึบของแผ่นสีทับ, ระดับการลดความสดของสี, จังหวะภาพกระตุก
export const DISTORTION = {
  tint: 0x7a3a9a,
  alpha: 0.2,
  saturation: -0.55,
  glitchEveryMs: 2800,
  glitchMs: 140,
}
