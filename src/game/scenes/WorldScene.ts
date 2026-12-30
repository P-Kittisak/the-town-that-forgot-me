import Phaser from 'phaser'
import { getMapAsset, INTERACT_MARKER } from '../../data/assetManifest'
import { audio } from '../../engine/audio/audioEngine'
import { requestAutosave } from '../../engine/save/autosave'
import { evaluateCondition } from '../../engine/state/conditions'
import { useGameStore } from '../../engine/state/gameStore'
import { registerWorld } from '../../engine/state/worldBridge'
import { useDialogueStore } from '../../engine/story/dialogueStore'
import { isUiBlocking, useUiStore } from '../../engine/ui/uiStore'
import type { WorldPosition } from '../../types/world'
import {
  DISTORTION,
  FOOTSTEP_INTERVAL_MS,
  GAME_HEIGHT,
  GAME_WIDTH,
  INTERACT_RANGE,
  INTERACT_REACH,
  PLAY_TIME_FLUSH_MS,
  SCENE_FADE_MS,
} from '../config'
import { NpcActor } from '../entities/NpcActor'
import { Player } from '../entities/Player'
import { InputManager } from '../systems/InputManager'
import { findNearest, rectContains, type Rect } from '../systems/interaction'
import { facingVector } from '../systems/movement'
import {
  parseMapObjects,
  RETURN_TARGET,
  type Exit,
  type MapObjects,
} from '../world/mapObjects'
import { SceneKey } from './sceneKeys'

const LAYER = { ground: 'Ground', obstacles: 'Obstacles', objects: 'Objects' }
const DEPTH = { actors: 10, marker: 20, overlay: 30 }

// สิ่งที่ผู้เล่นกดตรวจสอบได้ : วัตถุในแผนที่ หรือตัวละคร
type InteractTarget = Rect & { dialogue: string; npc?: NpcActor }

// Scene เดียวใช้กับทุกแผนที่ : เปลี่ยนแผนที่ด้วยการเริ่ม Scene ใหม่พร้อมตำแหน่งปลายทาง
export class WorldScene extends Phaser.Scene {
  private destination: WorldPosition = { mapId: '' }
  private player!: Player
  private controls!: InputManager
  private objects!: MapObjects
  private npcs: NpcActor[] = []
  private marker!: Phaser.GameObjects.Image
  private transitioning = false
  // เฟรมก่อนหน้ามีบทสนทนาหรือหน้าต่าง UI เปิดอยู่หรือไม่
  private wasBusy = false
  // เฟรมก่อนหน้ามีหน้าต่าง UI ที่รับปุ่มเองเปิดอยู่หรือไม่
  private uiWasOpen = false
  // ทางออกที่ผู้เล่นยืนอยู่ในตอนนี้ ใช้ให้ทางออกทำงานครั้งเดียวต่อการเดินเข้า 1 ครั้ง
  private currentExit: Exit | null = null
  private unsavedPlayTime = 0
  private sinceFootstep = 0

  constructor() {
    super(SceneKey.World)
  }

  init(data: WorldPosition) {
    this.destination = data
    this.transitioning = false
    this.wasBusy = false
    this.uiWasOpen = false
    this.currentExit = null
    this.npcs = []
  }

  create() {
    const mapId = this.destination.mapId
    const mapAsset = getMapAsset(mapId)
    if (!mapAsset) throw new Error(`ไม่มีแผนที่ "${mapId}" ใน Asset Manifest`)

    const map = this.make.tilemap({ key: mapAsset.id })
    const tilesets = Object.entries(mapAsset.tilesets).map(([name, textureId]) => {
      const tileset = map.addTilesetImage(name, textureId)
      if (!tileset) throw new Error(`แผนที่ "${mapId}" ไม่มี Tileset ชื่อ "${name}"`)
      return tileset
    })

    const solidLayers = [LAYER.ground, LAYER.obstacles].map((name) => {
      const layer = map.createLayer(name, tilesets)
      if (!layer) throw new Error(`แผนที่ "${mapId}" ไม่มี Layer ชื่อ "${name}"`)
      layer.setCollisionByProperty({ collides: true })
      return layer
    })

    this.objects = parseMapObjects(map.getObjectLayer(LAYER.objects)?.objects ?? [])
    const start = this.resolveStart()

    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
    this.player = new Player(this, start.x, start.y, start.facing)
    for (const layer of solidLayers) this.physics.add.collider(this.player, layer)

    this.npcs = this.objects.npcs.map((def) => new NpcActor(this, def))
    for (const npc of this.npcs) this.physics.add.collider(this.player, npc.sprite)
    this.watchGameState()

    this.marker = this.add.image(0, 0, INTERACT_MARKER.id).setDepth(DEPTH.marker).setVisible(false)
    this.controls = new InputManager(this)

    // ผู้เล่นที่เริ่มในพื้นที่ทางออก (เช่น โหลด Save) ไม่ถูกส่งออกทันที ต้องเดินออกแล้วเข้าใหม่
    this.currentExit = this.exitAt(this.player.feet)

    const camera = this.cameras.main
    camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels)
    camera.startFollow(this.player, true)
    camera.fadeIn(SCENE_FADE_MS, 0, 0, 0)

    if (mapAsset.distorted) this.applyDistortion()

    this.connectWorld()
    this.enterMap(mapId, mapAsset.ambience)
    if (import.meta.env.DEV) this.exposeDebugState()
  }

  update(time: number, delta: number) {
    if (this.transitioning) {
      this.player.halt()
      return
    }
    this.trackPlayTime(delta)
    this.sortActors()

    // ถามทุกปุ่มทุกเฟรม การกดที่ไม่ได้ใช้จะได้ไม่ค้างไปมีผลทีหลัง
    const interact = this.controls.consumeInteract()
    const menuUp = this.controls.consumeMenuUp()
    const menuDown = this.controls.consumeMenuDown()

    const dialogue = useDialogueStore.getState()

    // หน้าต่าง UI (กระเป๋า, ปริศนา ฯลฯ) รับปุ่มเองฝั่ง React ; ถ้ามีบทสนทนาค้างอยู่ บทสนทนาแสดงก่อน
    if (isUiBlocking() && !dialogue.node) {
      this.pause()
      this.uiWasOpen = true
      return
    }

    // เฟรมแรกหลังหน้าต่าง UI ปิด ไม่รับปุ่ม : ปุ่มที่ใช้ปิดหน้าต่างจะได้ไม่มีผลกับบทสนทนาหรือวัตถุตรงหน้า
    const ignoreInput = this.uiWasOpen
    this.uiWasOpen = false

    if (dialogue.node) {
      this.pause()
      if (ignoreInput) return
      if (menuUp) dialogue.moveSelection(-1)
      if (menuDown) dialogue.moveSelection(1)
      if (interact) dialogue.confirm()
      return
    }

    // เฟรมแรกหลังบทสนทนาจบก็ไม่รับปุ่มเช่นกัน
    if (this.wasBusy) {
      this.wasBusy = false
      return
    }

    const movement = this.controls.getMovement()
    this.player.move(movement)
    this.playFootsteps(movement.x !== 0 || movement.y !== 0, delta)

    const target = this.findInteractTarget()
    this.updateMarker(target, time)
    if (interact && target) {
      this.player.halt()
      target.npc?.faceToward(this.player.feet)
      dialogue.start(target.dialogue)
      return
    }

    this.checkExits()
  }

  // ตำแหน่งเริ่มของผู้เล่น : ใช้พิกัดถ้ามี (โหลดจาก Save) ไม่มีใช้จุดเกิดของแผนที่
  private resolveStart() {
    const { x, y, facing, spawnId, mapId } = this.destination
    const spawn =
      (spawnId ? this.objects.spawns[spawnId] : undefined) ?? Object.values(this.objects.spawns)[0]
    if (x !== undefined && y !== undefined) {
      return { x, y, facing: facing ?? spawn?.facing ?? 'down' }
    }
    if (!spawn) throw new Error(`แผนที่ "${mapId}" ไม่มีจุดเกิด`)
    return spawn
  }

  private currentPosition(): WorldPosition {
    const feet = this.player.feet
    return { mapId: this.destination.mapId, x: feet.x, y: feet.y, facing: this.player.facing }
  }

  // ให้ระบบนอกฉาก (Save / Load, ผลของบทสนทนา) ถามตำแหน่งและสั่งย้ายผู้เล่นได้ระหว่างที่ Scene นี้ทำงาน
  private connectWorld() {
    registerWorld({
      getPosition: () => this.currentPosition(),
      travel: (position) => this.changeMap(position),
      flushPlayTime: () => this.flushPlayTime(),
    })
    this.onClose(() => {
      this.flushPlayTime()
      registerWorld(null)
    })
  }

  // เรียก cleanup ครั้งเดียวเมื่อ Scene นี้จบ ไม่ว่าจะเพราะเปลี่ยนแผนที่ (SHUTDOWN)
  // หรือทั้งเกมถูกทำลายตอนกลับเมนูหลัก (DESTROY ซึ่ง Phaser ไม่ส่ง SHUTDOWN ให้ก่อน)
  private onClose(cleanup: () => void) {
    let done = false
    const run = () => {
      if (done) return
      done = true
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, run)
      this.events.off(Phaser.Scenes.Events.DESTROY, run)
      cleanup()
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, run)
    this.events.once(Phaser.Scenes.Events.DESTROY, run)
  }

  // ตัวละครและวัตถุกีดขวางปรากฏหรือหายตามสถานะเกม จึงตรวจใหม่ทุกครั้งที่สถานะเปลี่ยน
  private watchGameState() {
    const refresh = () => {
      const state = useGameStore.getState()
      for (const npc of this.npcs) npc.setActive(evaluateCondition(npc.def.visibleWhen, state))
    }
    refresh()
    this.onClose(useGameStore.subscribe(refresh))
  }

  private enterMap(mapId: string, ambience: Parameters<typeof audio.setAmbience>[0]) {
    const game = useGameStore.getState()
    game.setLocation(this.currentPosition())
    game.applyEffects([{ setFlag: `visited.${mapId}` }])
    audio.setAmbience(ambience)
    useUiStore.getState().pushToast('toast.location', { map: `map.${mapId}` })
    requestAutosave()
  }

  private trackPlayTime(delta: number) {
    this.unsavedPlayTime += delta
    if (this.unsavedPlayTime >= PLAY_TIME_FLUSH_MS) this.flushPlayTime()
  }

  private flushPlayTime() {
    if (this.unsavedPlayTime <= 0) return
    useGameStore.getState().addPlayTime(this.unsavedPlayTime)
    this.unsavedPlayTime = 0
  }

  private playFootsteps(moving: boolean, delta: number) {
    if (!moving) {
      this.sinceFootstep = FOOTSTEP_INTERVAL_MS
      return
    }
    this.sinceFootstep += delta
    if (this.sinceFootstep >= FOOTSTEP_INTERVAL_MS) {
      this.sinceFootstep = 0
      audio.play('step')
    }
  }

  // ตัวที่ยืนต่ำกว่าบนจอ (อยู่ใกล้กล้องกว่า) วาดทับตัวที่ยืนสูงกว่า
  private sortActors() {
    this.player.setDepth(DEPTH.actors + this.player.y / 10000)
    for (const npc of this.npcs) npc.sprite.setDepth(DEPTH.actors + npc.sprite.y / 10000)
  }

  private pause() {
    this.wasBusy = true
    this.player.halt()
    this.marker.setVisible(false)
  }

  // สิ่งที่ใกล้จุดตรงหน้าผู้เล่นที่สุด
  private findInteractTarget(): InteractTarget | null {
    const feet = this.player.feet
    const direction = facingVector(this.player.facing)
    const probe = {
      x: feet.x + direction.x * INTERACT_REACH,
      y: feet.y + direction.y * INTERACT_REACH,
    }
    const targets: InteractTarget[] = [
      ...this.objects.interactables,
      ...this.npcs
        .filter((npc) => npc.active)
        .map((npc) => ({ ...npc.rect, dialogue: npc.def.dialogue, npc })),
    ]
    return findNearest(probe, targets, INTERACT_RANGE)
  }

  private updateMarker(target: InteractTarget | null, time: number) {
    this.marker.setVisible(target !== null)
    if (!target) return
    const bob = Math.round(Math.sin(time / 200) * 1.5)
    // วัตถุ : วางบนตัววัตถุ เพราะวางเหนือวัตถุจะบังผู้เล่นที่ยืนอยู่ด้านบน ; ตัวละคร : วางเหนือหัว
    const y = target.npc
      ? target.npc.sprite.getTopCenter().y - 6
      : target.y + target.height / 2 - 2
    this.marker.setPosition(target.x + target.width / 2, y + bob)
  }

  // ภาพของพื้นที่ความทรงจำ : สีซีดอมม่วง ขอบมืด และภาพกระตุกเป็นระยะ
  private applyDistortion() {
    const camera = this.cameras.main
    const overlay = this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, DISTORTION.tint, DISTORTION.alpha)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setBlendMode(Phaser.BlendModes.SCREEN)

    // เอฟเฟกต์หลังการวาดมีเฉพาะตัววาดแบบ WebGL ; ตัววาดแบบ Canvas ได้แค่แผ่นสีทับ
    if (this.game.renderer.type === Phaser.WEBGL) {
      camera.postFX.addColorMatrix().saturate(DISTORTION.saturation)
      camera.postFX.addVignette(0.5, 0.5, 0.85, 0.5)
    }

    this.time.addEvent({
      delay: DISTORTION.glitchEveryMs,
      loop: true,
      callback: () => {
        camera.shake(DISTORTION.glitchMs, 0.004)
        overlay.setAlpha(DISTORTION.alpha * 1.8)
        this.time.delayedCall(DISTORTION.glitchMs, () => overlay.setAlpha(DISTORTION.alpha))
      },
    })
  }

  private exitAt(point: { x: number; y: number }): Exit | null {
    return this.objects.exits.find((candidate) => rectContains(candidate, point)) ?? null
  }

  // ทางออกทำงานเมื่อผู้เล่นเดินเข้ามาในพื้นที่ ไม่ทำซ้ำระหว่างที่ยังยืนอยู่ข้างใน
  private checkExits() {
    const exit = this.exitAt(this.player.feet)
    if (exit === this.currentExit) return
    this.currentExit = exit
    if (!exit) return

    if (exit.targetMap === RETURN_TARGET) {
      // ทางออกจากความทรงจำ : ระบบความทรงจำเป็นผู้พากลับไปตำแหน่งเดิม
      this.player.halt()
      useGameStore.getState().applyEffects([{ leaveMemory: true }])
    } else if (evaluateCondition(exit.requires, useGameStore.getState())) {
      this.changeMap({ mapId: exit.targetMap, spawnId: exit.targetSpawn })
    } else if (exit.lockedDialogue) {
      this.player.halt()
      useDialogueStore.getState().start(exit.lockedDialogue)
    }
  }

  private changeMap(position: WorldPosition) {
    if (!getMapAsset(position.mapId)) {
      console.error(`ปลายทางคือแผนที่ "${position.mapId}" ที่ไม่มีใน Asset Manifest`)
      return
    }
    if (this.transitioning) return
    this.transitioning = true
    this.player.halt()
    this.marker.setVisible(false)
    audio.play('door')
    const camera = this.cameras.main
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(position))
    camera.fadeOut(SCENE_FADE_MS, 0, 0, 0)
  }

  // ให้ Test บน Browser อ่านสถานะเกมได้ (เฉพาะโหมด Dev)
  private exposeDebugState() {
    const api: NonNullable<Window['__ttfm']> = {
      getState: () => {
        const position = this.currentPosition()
        return {
          mapId: position.mapId,
          x: position.x ?? 0,
          y: position.y ?? 0,
          facing: this.player.facing,
          transitioning: this.transitioning,
        }
      },
      // เตรียมสถานะสำหรับ Test : ทำ Effect แล้วย้ายผู้เล่น
      applyEffects: (effects) => useGameStore.getState().applyEffects(effects),
      solvePuzzle: (puzzleId) => useGameStore.getState().solvePuzzle(puzzleId),
      travel: (position) => this.changeMap(position),
      audio: () => ({
        state: audio.state,
        ambience: audio.currentAmbience,
        log: [...audio.log],
      }),
    }
    window.__ttfm = api
    this.onClose(() => {
      if (window.__ttfm === api) delete window.__ttfm
    })
  }
}
