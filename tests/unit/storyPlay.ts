import { expect } from 'vitest'
import {
  flagValue,
  game,
  questStatus,
  readToEnd,
  solve,
  talk,
  walkTo,
  type StoryRun,
} from './storyDriver'

// เล่นเนื้อเรื่องทีละ Chapter ตามเส้นทางที่กำหนด ผ่านตัวขับเนื้อเรื่อง (ไม่มีฉากเกม)

// เส้นทางการเล่น : ตัวเลือกที่มีผลกับฉากจบ
export type Route = {
  // เก็บหลักฐานลับครบทุกชิ้นหรือไม่
  secrets: boolean
  // ตอบเสียงในโทรศัพท์ (Chapter 4)
  phone: 'why' | 'refuse' | 'agree'
  // ตอบเร็นอีกคน (Chapter 6)
  otherRen: 'deny' | 'doubt' | 'ask'
  // ใจดีกับยุยในความทรงจำหรือไม่ (Chapter 2 และ 5)
  kindToYui: boolean
  // คำตอบสุดท้าย (Chapter 8)
  final: 'truth' | 'stay' | 'promise' | 'other'
  // รับสายหรือปล่อยให้ดังในคืนแรก (Prologue)
  firstCall?: 'choice_answer' | 'choice_ignore'
  // ตอบฮินะสองครั้ง (Chapter 3)
  hinaFirst?: 'believe' | 'doubt'
  hinaSecond?: 'gentle' | 'press'
}

export const BASE: Route = { secrets: false, phone: 'refuse', otherRen: 'deny', kindToYui: false, final: 'truth' }

let run: StoryRun

// กำหนดรอบการเล่นที่ฟังก์ชันในไฟล์นี้จะใช้
export function setRun(next: StoryRun): void {
  run = next
}

export function playPrologue(route: Route = BASE) {
  talk('station_bench')
  talk('station_timetable')
  talk('station_locker')
  solve('station_locker')
  walkTo(run, 'station_front')
  talk('public_telephone', [route.firstCall ?? 'choice_answer'])
  expect(questStatus('prologue_arrival')).toBe('completed')
  talk('prologue_leave')
  expect(run.mapId()).toBe('town_street')
}

export function playChapter1(_route: Route = BASE) {
  expect(questStatus('ch1_empty_town')).toBe('active')
  walkTo(run, 'town_residential')
  talk('ch1_house_door')
  talk('ch1_nameplate')
  talk('ch1_neighbor')
  walkTo(run, 'town_street')
  talk('ch1_shop_window')
  talk('ch1_shopkeeper')
  walkTo(run, 'town_temple')
  talk('ch1_priest')
  talk('ch1_calendar_sign')
  talk('ch1_register_box')
  solve('temple_register')
  talk('ch1_grave')
  expect(questStatus('ch1_empty_town')).toBe('completed')
}

export function playChapter2(route: Route) {
  expect(questStatus('ch2_house')).toBe('active')
  talk('ch1_grave') // กุญแจใต้ดอกไม้
  walkTo(run, 'town_residential')
  talk('ch1_house_door')
  expect(run.mapId()).toBe('house_interior')
  talk('ch2_family_photo')
  talk('ch2_table')
  talk('ch2_shoes')
  if (route.secrets) talk('ch2_futon')
  talk('ch2_drawer')
  solve('house_drawer')

  talk('ch2_family_photo') // รูปดึงเร็นเข้าไปในความทรงจำ
  expect(run.mapId()).toBe('memory_house')
  expect(game().memoryReturn?.mapId).toBe('house_interior')
  talk('ch2_mem_mother')
  talk('ch2_mem_yui', [route.kindToYui ? 'kind' : 'doubt'])
  game().applyEffects([{ leaveMemory: true }]) // เดินออกประตู
  expect(run.mapId()).toBe('house_interior')
  expect(game().memoryReturn).toBeNull()

  talk('ch2_family_photo')
  expect(questStatus('ch2_house')).toBe('completed')
}

export function playChapter3(route: Route) {
  expect(questStatus('ch3_shrine')).toBe('active')
  walkTo(run, 'old_shrine')
  talk('ch3_hina', [route.hinaFirst ?? 'believe'])
  for (const tree of ['pine', 'plum', 'bamboo', 'cherry']) talk(`ch3_torii_${tree}`)
  expect(game().items).toContain('torii_names')
  if (route.secrets) talk('ch3_ema')
  talk('ch3_offering_box')
  solve('shrine_plaques')
  talk('ch3_hina', [route.hinaSecond ?? 'gentle'])
  expect(questStatus('ch3_shrine')).toBe('completed')
}

export function playChapter4(route: Route) {
  expect(questStatus('ch4_call')).toBe('active')
  walkTo(run, 'station_front')
  talk('public_telephone', [route.phone])
  talk('public_telephone') // เทปในช่องรับเหรียญ
  expect(questStatus('ch4_call')).toBe('completed')
  if (route.secrets) {
    walkTo(run, 'station_platform')
    talk('station_timetable')
  }
}

export function playChapter5(route: Route) {
  expect(questStatus('ch5_school')).toBe('active')
  walkTo(run, 'town_residential')
  talk('ch5_school_gate')
  expect(run.mapId()).toBe('memory_school')
  talk('ch5_blackboard')
  talk('ch5_register')
  talk('ch5_desk17')
  if (route.secrets) talk('ch5_desk16')
  talk('ch5_hina_student')
  talk('ch5_cabinet')
  game().solvePuzzle('school_cabinet')
  readToEnd([route.kindToYui ? 'warm' : 'cold'])
  expect(questStatus('ch5_school')).toBe('completed')
  // ออกจากความทรงจำไปโผล่ที่อีกฟากหนึ่ง ไม่ได้กลับไปที่เดิม
  expect(run.mapId()).toBe('other_side')
  expect(game().memoryReturn).toBeNull()
}

export function playChapter6(route: Route) {
  expect(questStatus('ch6_other')).toBe('active')
  if (route.secrets) talk('ch6_sign')
  talk('ch6_exit_west')
  talk('ch6_exit_north')
  talk('ch6_exit_east')
  expect(run.mapId()).toBe('other_core')
  talk('ch6_other_ren', [route.otherRen])
  expect(questStatus('ch6_other')).toBe('completed')
  talk('ch7_kuroda_core')
  expect(run.mapId()).toBe('underground')
}

export function playChapter7(route: Route) {
  expect(questStatus('ch7_truth')).toBe('active')
  talk('ch7_kuroda')
  for (const log of ['festival', 'alarm', 'yui', 'save']) talk(`ch7_log_${log}`)
  talk('ch7_core_door')
  solve('facility_timeline')
  if (route.secrets) talk('ch7_secret_log')
  talk('ch7_core')
  expect(questStatus('ch7_truth')).toBe('completed')
}

export function playChapter8(route: Route) {
  expect(questStatus('ch8_last')).toBe('active')
  talk('ch7_core') // เปิดความทรงจำที่ถูกปฏิเสธ
  expect(run.mapId()).toBe('memory_night')
  talk('ch8_mother')
  talk('ch8_girl')
  talk('ch8_yui', [route.final])
  expect(questStatus('ch8_last')).toBe('completed')
}

// ลำดับการเล่นของทั้งเกม ใช้ไล่เล่นทีละบท (เช่น บันทึกแล้วโหลดคั่นระหว่างบท)
export const CHAPTERS: ((route: Route) => void)[] = [
  playPrologue,
  playChapter1,
  playChapter2,
  playChapter3,
  playChapter4,
  playChapter5,
  playChapter6,
  playChapter7,
  playChapter8,
]

export function playWholeGame(route: Route): string {
  playPrologue(route)
  playChapter1(route)
  playChapter2(route)
  playChapter3(route)
  playChapter4(route)
  playChapter5(route)
  playChapter6(route)
  playChapter7(route)
  playChapter8(route)
  const reached = run.events.filter((event) => event.type === 'ending-reached')
  expect(reached).toHaveLength(1)
  return String(flagValue('ending.reached'))
}
