import Phaser from 'phaser'
import { ASSETS, type SpriteSheetAsset } from '../../data/assetManifest'
import { useGameStore } from '../../engine/state/gameStore'
import { SceneKey } from './sceneKeys'

// โหลด Asset ทั้งหมดจาก Manifest สร้าง Animation แล้วส่งต่อไป WorldScene ที่ตำแหน่งในสถานะเกม
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot)
  }

  preload() {
    this.load.setBaseURL(import.meta.env.BASE_URL)

    for (const asset of ASSETS) {
      switch (asset.category) {
        case 'tileset':
        case 'effect':
        case 'prop':
          this.load.image(asset.id, asset.path)
          break
        case 'character':
          this.load.spritesheet(asset.id, asset.path, {
            frameWidth: asset.frameWidth,
            frameHeight: asset.frameHeight,
          })
          break
        case 'map':
          this.load.tilemapTiledJSON(asset.id, asset.path)
          break
        default: {
          // ถ้าเพิ่มประเภท Asset ใหม่แล้วลืมใส่ที่นี่ TypeScript จะแจ้งตรงบรรทัดนี้
          const unhandled: never = asset
          throw new Error(`ไม่รู้วิธีโหลด Asset : ${JSON.stringify(unhandled)}`)
        }
      }
    }
  }

  create() {
    for (const asset of ASSETS) {
      if (asset.category === 'character') this.createWalkAnimations(asset)
    }
    this.scene.start(SceneKey.World, useGameStore.getState().location)
  }

  private createWalkAnimations(sheet: SpriteSheetAsset) {
    const { directions, framesPerDirection, walkCycle, frameRate } = sheet.animation
    directions.forEach((direction, row) => {
      this.anims.create({
        key: `${sheet.id}-walk-${direction}`,
        frames: walkCycle.map((frame) => ({
          key: sheet.id,
          frame: row * framesPerDirection + frame,
        })),
        frameRate,
        repeat: -1,
      })
    })
  }
}
