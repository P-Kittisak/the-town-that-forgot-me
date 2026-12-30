import Phaser from 'phaser'
import { getAsset, type SpriteSheetAsset } from '../../data/assetManifest'
import { TILE_SIZE } from '../config'
import type { Rect } from '../systems/interaction'
import type { Facing, Vec2 } from '../systems/movement'
import type { Npc } from '../world/mapObjects'

// กล่องชนของตัวละครอยู่ที่เท้า ขนาดเดียวกับผู้เล่น
const CHARACTER_BODY = { width: 10, height: 8, offsetX: 3, offsetY: 16 }

// ตัวละครหรือวัตถุกีดขวางที่วางในแผนที่ : ยืนอยู่กับที่ ชนได้ และตรวจสอบได้
export class NpcActor {
  readonly def: Npc
  readonly sprite: Phaser.Physics.Arcade.Sprite
  // พื้นที่ 1 Tile รอบตำแหน่งเท้า ใช้หาว่าผู้เล่นกำลังหันเข้าหาอยู่หรือไม่
  readonly rect: Rect
  private readonly sheet: SpriteSheetAsset | null

  constructor(scene: Phaser.Scene, def: Npc) {
    const asset = getAsset(def.sprite)
    if (!asset || (asset.category !== 'character' && asset.category !== 'prop')) {
      throw new Error(`วัตถุ "${def.name}" ในแผนที่ใช้ภาพ "${def.sprite}" ที่ไม่ใช่ตัวละครหรือวัตถุกีดขวาง`)
    }
    this.def = def
    this.sheet = asset.category === 'character' ? asset : null
    this.rect = {
      x: def.x - TILE_SIZE / 2,
      y: def.y - TILE_SIZE / 2,
      width: TILE_SIZE,
      height: TILE_SIZE,
    }

    this.sprite = scene.physics.add.sprite(def.x, def.y, def.sprite, 0)
    const body = this.sprite.body as Phaser.Physics.Arcade.Body
    body.setImmovable(true)
    body.moves = false

    if (this.sheet) {
      const { width, height, offsetX, offsetY } = CHARACTER_BODY
      body.setSize(width, height).setOffset(offsetX, offsetY)
      // เลื่อนภาพขึ้นให้กล่องชนที่เท้าอยู่ตรงตำแหน่งที่กำหนดในแผนที่
      const feetOffset = offsetY + height / 2 - this.sprite.height / 2
      body.reset(def.x, def.y - feetOffset)
    }
    this.face(def.facing)
  }

  get active(): boolean {
    return this.sprite.visible
  }

  // ซ่อนแล้วจะไม่ชนและตรวจสอบไม่ได้
  setActive(active: boolean): void {
    this.sprite.setVisible(active)
    ;(this.sprite.body as Phaser.Physics.Arcade.Body).enable = active
  }

  face(facing: Facing): void {
    if (!this.sheet) return
    const { directions, framesPerDirection } = this.sheet.animation
    this.sprite.setFrame(directions.indexOf(facing) * framesPerDirection)
  }

  // หันเข้าหาจุดที่กำหนด (ใช้ตอนผู้เล่นเข้ามาคุย)
  faceToward(point: Vec2): void {
    const dx = point.x - this.def.x
    const dy = point.y - this.def.y
    if (Math.abs(dx) > Math.abs(dy)) this.face(dx < 0 ? 'left' : 'right')
    else this.face(dy < 0 ? 'up' : 'down')
  }
}
