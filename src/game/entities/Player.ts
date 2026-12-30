import Phaser from 'phaser'
import { PLAYER_SHEET } from '../../data/assetManifest'
import { PLAYER_SPEED } from '../config'
import { facingFromMovement, type Facing, type Vec2 } from '../systems/movement'

// กล่องชนอยู่ที่เท้า เล็กกว่าตัวภาพ เพื่อให้หัวซ้อนทับสิ่งที่อยู่ด้านบนได้
const BODY = { width: 10, height: 8, offsetX: 3, offsetY: 16 }

export const walkAnimationKey = (facing: Facing) => `${PLAYER_SHEET.id}-walk-${facing}`

export class Player extends Phaser.Physics.Arcade.Sprite {
  facing: Facing = 'down'

  constructor(scene: Phaser.Scene, feetX: number, feetY: number, facing: Facing) {
    super(scene, 0, 0, PLAYER_SHEET.id, 0)
    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.arcadeBody.setSize(BODY.width, BODY.height).setOffset(BODY.offsetX, BODY.offsetY)
    this.setCollideWorldBounds(true)
    this.placeFeetAt(feetX, feetY)
    this.facing = facing
    this.halt()
  }

  private get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body
  }

  // จุดกลางกล่องชน ใช้เป็นตำแหน่งของผู้เล่นในโลก
  get feet(): Vec2 {
    const { center } = this.arcadeBody
    return { x: center.x, y: center.y }
  }

  placeFeetAt(x: number, y: number): void {
    const centerOffsetX = BODY.offsetX + BODY.width / 2 - this.width / 2
    const centerOffsetY = BODY.offsetY + BODY.height / 2 - this.height / 2
    this.arcadeBody.reset(x - centerOffsetX, y - centerOffsetY)
  }

  move(movement: Vec2): void {
    if (movement.x === 0 && movement.y === 0) {
      this.halt()
      return
    }
    this.setVelocity(movement.x * PLAYER_SPEED, movement.y * PLAYER_SPEED)
    this.facing = facingFromMovement(movement, this.facing)
    this.anims.play(walkAnimationKey(this.facing), true)
  }

  halt(): void {
    this.setVelocity(0, 0)
    this.anims.stop()
    const { directions, framesPerDirection } = PLAYER_SHEET.animation
    this.setFrame(directions.indexOf(this.facing) * framesPerDirection)
  }
}
