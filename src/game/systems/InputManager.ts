import Phaser from 'phaser'
import { normalizeMovement, type Vec2 } from './movement'
import { virtualInput } from './virtualInput'

type Key = Phaser.Input.Keyboard.Key
type Action = 'interact' | 'menuUp' | 'menuDown'

// ใช้ event.code (ตำแหน่งปุ่มบนคีย์บอร์ด) จึงใช้ได้แม้เครื่องตั้งแป้นพิมพ์เป็นภาษาไทย
const ACTION_BY_CODE: Record<string, Action> = {
  KeyE: 'interact',
  Space: 'interact',
  Enter: 'interact',
  KeyW: 'menuUp',
  ArrowUp: 'menuUp',
  KeyS: 'menuDown',
  ArrowDown: 'menuDown',
}

// รวม Input จากคีย์บอร์ดและปุ่มบนจอสัมผัสให้ Scene ถามได้จากที่เดียว
export class InputManager {
  private readonly up: Key[]
  private readonly down: Key[]
  private readonly left: Key[]
  private readonly right: Key[]
  private readonly pressed: Record<Action, boolean> = {
    interact: false,
    menuUp: false,
    menuDown: false,
  }

  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard
    if (!keyboard) throw new Error('Scene นี้ไม่ได้เปิดใช้คีย์บอร์ด')
    const keys = (...names: string[]) => names.map((name) => keyboard.addKey(name))

    this.up = keys('W', 'UP')
    this.down = keys('S', 'DOWN')
    this.left = keys('A', 'LEFT')
    this.right = keys('D', 'RIGHT')
    keyboard.addCapture(['E', 'SPACE', 'ENTER'])

    // จำการกดจาก Event โดยตรง ไม่ใช้ JustDown ของ Phaser
    // เพราะถ้ากดแล้วปล่อยภายในเฟรมเดียว JustDown จะถูกล้างก่อนที่ Scene จะได้ถาม ทำให้การกดหาย
    const onKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_BY_CODE[event.code]
      if (action && !event.repeat) this.pressed[action] = true
    }
    keyboard.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, onKeyDown)
    // เลิกฟังเมื่อเปลี่ยนแผนที่ ; ถ้าทั้งเกมถูกทำลาย Phaser ล้างตัวฟังของคีย์บอร์ดให้เอง
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, onKeyDown)
    })
  }

  getMovement(): Vec2 {
    const held = (keys: Key[]) => keys.some((key) => key.isDown)
    const x = (held(this.right) ? 1 : 0) - (held(this.left) ? 1 : 0)
    const y = (held(this.down) ? 1 : 0) - (held(this.up) ? 1 : 0)
    if (x !== 0 || y !== 0) return normalizeMovement(x, y)

    const touch = virtualInput.getMove()
    return normalizeMovement(touch.x, touch.y)
  }

  // คืน true ครั้งเดียวต่อการกด 1 ครั้ง
  consumeInteract(): boolean {
    const touch = virtualInput.consumeInteract()
    return this.consume('interact') || touch
  }

  consumeMenuUp(): boolean {
    return this.consume('menuUp')
  }

  consumeMenuDown(): boolean {
    return this.consume('menuDown')
  }

  private consume(action: Action): boolean {
    const wasPressed = this.pressed[action]
    this.pressed[action] = false
    return wasPressed
  }
}
