import Phaser from 'phaser'
import { GAME_HEIGHT, GAME_WIDTH } from './config'
import { BootScene } from './scenes/BootScene'
import { WorldScene } from './scenes/WorldScene'

export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#05060a',
    pixelArt: true,
    roundPixels: true,
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 0 } },
    },
    scene: [BootScene, WorldScene],
  })
}
