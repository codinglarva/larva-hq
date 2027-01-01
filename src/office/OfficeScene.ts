import { Application, Container, Graphics, Sprite, Texture, type Ticker } from 'pixi.js'
import { BOARD_RECT, OFFICE_H, OFFICE_W, PARTITION_SPANS, PARTITION_X, SPOTS } from '../assets/layout'
import ownerSprite from '../assets/sprites/owner.svg'
import { SPRITE_H, SPRITE_W, STAFF, type RoleId } from '../assets/staff'
import { placeOf } from '../domain/derive'
import type { Snapshot, Status } from '../domain/types'
import { OWNER_WINDOW, WINDOW_XS, WINDOW_Y, daylight, paintSky } from './daylight'
import { WALK_SPEED, createActor, retarget, stepActor, type Actor } from './actors'
import { LARVA_H, LARVA_W, paintAmbient, paintBubble, paintLarva } from './paintActors'
import { paintBackground, paintOfficeDetails } from './paintBackground'
import { paintBreak } from './paintBreak'
import { paintDesk, paintReviewBench } from './paintFurniture'
import { paintNight, paintNightDetails } from './paintNight'
import { paintOwner, type OwnerAction } from './paintOwner'
import { createGlow, createPainted, type Painted } from './painter'

/** 책상 캔버스 안에서 책상 기준점이 놓이는 위치 */
const DESK_OX = 30
const DESK_OY = 41
const DESK_W = 82
const DESK_H = 52

const LAMPS = [86, 180, 274, 394, OWNER_WINDOW.x + OWNER_WINDOW.w / 2]
const DESK_GLOW: Partial<Record<Status, string>> = {
  working: '#8fe07a30',
  done: '#f3d38c38',
  error: '#ff5a5a40',
  review: '#9bdcf630',
  waiting: '#ffb86b40',
}
/** 위치는 매 프레임 갱신하고, 작은 픽셀 그림은 초당 12장만 다시 그린다. */
const PIXEL_FPS = 12

function pixelTexture(canvas: HTMLCanvasElement): Texture {
  const tex = Texture.from(canvas)
  tex.source.scaleMode = 'nearest'
  return tex
}

function loadSprite(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = SPRITE_W
      c.height = SPRITE_H
      c.getContext('2d')?.drawImage(img, 0, 0)
      resolve(c)
    }
    img.onerror = () => reject(new Error(`스프라이트를 불러오지 못했습니다: ${url}`))
    img.src = url
  })
}

/** 필요할 때만 다시 그리는 작은 그림 */
interface Layer {
  painted: Painted
  texture: Texture
  key: string
}

function layer(w: number, h: number, ox = 0, oy = 0): Layer {
  const painted = createPainted(w, h, ox, oy)
  return { painted, texture: pixelTexture(painted.canvas), key: '' }
}

interface Larva {
  node: Container
  ctx: CanvasRenderingContext2D
  texture: Texture
  img: HTMLCanvasElement
  key: string
}

/**
 * 사옥 장면. 640×360 논리 해상도로 그리고, 화면 크기에 맞게 CSS로 확대한다.
 * 이 클래스는 Snapshot만 알고 React나 데이터 출처를 모른다.
 */
export class OfficeScene {
  readonly app = new Application()
  /** 직원별 현재 위치. 이름표를 붙일 때 읽는다. */
  readonly actors = Object.fromEntries(STAFF.map((s) => [s.id, createActor(s.id)])) as Record<RoleId, Actor>
  /** 한 프레임을 그린 뒤 불린다 */
  onFrame: (() => void) | null = null
  /** 재생 배속. 걷는 속도에 반영한다. */
  speed = 1
  /** 데모 시각(분). 벽시계에 쓴다. */
  clock = 0
  /** 창밖과 조명에 쓰는 하루 중 시각(자정부터 센 분) */
  minuteOfDay = 9 * 60
  /** 직원의 이동과 몸짓, 사장님 동작과 실내 연출을 함께 멈춘다. */
  paused = false
  /** true면 움직임을 멈추고 이동은 바로 배치한다 */
  reducedMotion = false

  private snap: Snapshot | null = null
  private t = 0
  private bubbleStart: Partial<Record<RoleId, number>> = {}
  private ownerImage!: HTMLCanvasElement
  private ownerAction: OwnerAction = 'leave'
  private ownerElapsed = Infinity
  private furniture = new Container()
  private cast = new Container()
  private larvae = {} as Record<RoleId, Larva>
  private desks = {} as Record<RoleId, Layer>
  private deskGlow = {} as Record<RoleId, Sprite>
  private bench = layer(39, 119, 375, 224)
  private fx = layer(OFFICE_W, OFFICE_H)
  private sky = layer(OWNER_WINDOW.x + OWNER_WINDOW.w - WINDOW_XS[0], 26, WINDOW_XS[0], WINDOW_Y)
  private dim = new Sprite(Texture.WHITE)
  private nightTone = layer(OFFICE_W, OFFICE_H)
  private nightLights = layer(OFFICE_W, OFFICE_H)
  private toneSprite = new Sprite(this.nightTone.texture)
  private lightSprite = new Sprite(this.nightLights.texture)
  private dusk = new Sprite(Texture.WHITE)
  private ceiling = new Graphics()
  private beams = new Graphics()
  private beamKey = -1
  private boardGlow!: Sprite
  private glowTextures = new Map<string, Texture>()

  async init(): Promise<void> {
    await this.app.init({
      width: OFFICE_W,
      height: OFFICE_H,
      background: '#A47A50',
      antialias: false,
      resolution: 1,
      autoDensity: false,
      preference: 'webgl',
    })
    const [owner, ...sprites] = await Promise.all([loadSprite(ownerSprite), ...STAFF.map((s) => loadSprite(s.sprite))])
    this.ownerImage = owner

    const bg = createPainted(OFFICE_W, OFFICE_H)
    paintBackground(bg.R)
    this.cast.sortableChildren = true
    this.app.stage.addChild(new Sprite(pixelTexture(bg.canvas)), this.furniture)

    STAFF.forEach((s, i) => {
      const spot = SPOTS[s.id].desk
      const dx = spot.x + 13
      const desk = layer(DESK_W, DESK_H, dx - DESK_OX, spot.y - DESK_OY)
      const deskSprite = new Sprite(desk.texture)
      deskSprite.position.set(dx - DESK_OX, spot.y - DESK_OY)
      this.desks[s.id] = desk

      const canvas = document.createElement('canvas')
      canvas.width = LARVA_W
      canvas.height = LARVA_H
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다')
      const texture = pixelTexture(canvas)
      const node = new Container()
      const shadow = new Graphics().rect(-14, -1, 30, 3).rect(-11, 2, 24, 1).fill({ color: 0x000000, alpha: 0.2 })
      const body = new Sprite(texture)
      body.position.set(-18, -25)
      node.addChild(shadow, body)
      this.larvae[s.id] = { node, ctx, texture, img: sprites[i], key: '' }
      this.furniture.addChild(deskSprite)
      this.cast.addChild(node)

      const glow = new Sprite(Texture.WHITE)
      glow.anchor.set(0.5)
      glow.position.set(spot.x + 44, spot.y - 20)
      glow.blendMode = 'add'
      this.deskGlow[s.id] = glow
    })

    const benchSprite = new Sprite(this.bench.texture)
    benchSprite.position.set(375, 224)
    this.furniture.addChild(benchSprite)

    // 칸막이는 낮은 가림막이라, 그 뒤(위쪽)를 걷는 직원 앞에 그린다
    for (const [y, h] of PARTITION_SPANS) {
      const wall = new Graphics().rect(PARTITION_X - 1, y, 2, h).fill('#5d4027').rect(PARTITION_X - 1, y, 1, h).fill('#8A6240')
      wall.alpha = 0.55
      wall.zIndex = y + h
      this.cast.addChild(wall)
    }

    this.buildLighting()
    this.app.ticker.add(this.frame)
  }

  /** 실내에만 색조를 입히고 창밖, 직원과 상태 기호는 밝게 유지한다. */
  private buildLighting(): void {
    this.dim.setSize(OFFICE_W, OFFICE_H)
    this.dusk.setSize(OFFICE_W, OFFICE_H)
    this.dusk.tint = '#101748'
    this.dim.blendMode = this.toneSprite.blendMode = 'multiply'
    this.lightSprite.blendMode = 'screen'
    this.beams.blendMode = 'add'
    const skySprite = new Sprite(this.sky.texture)
    skySprite.position.set(WINDOW_XS[0], WINDOW_Y)
    this.boardGlow = new Sprite(Texture.from(createGlow(50, '#aded8426')))
    this.boardGlow.anchor.set(0.5)
    this.boardGlow.position.set(382, 24)
    this.boardGlow.blendMode = 'add'
    const stage = this.app.stage
    stage.addChild(this.dim, this.toneSprite, this.dusk, skySprite, this.beams, this.lightSprite, this.boardGlow)
    for (const s of STAFF) stage.addChild(this.deskGlow[s.id])

    const lamps = this.ceiling
    for (const x of LAMPS) {
      lamps.rect(x, 0, 1, 10).fill('#0A1912')
      lamps.rect(x - 4, 10, 9, 3).fill('#2B4C39')
      lamps.rect(x - 5, 13, 11, 2).fill('#3F7353')
      lamps.rect(x - 2, 15, 5, 1).fill('#FFE9B0')
    }
    stage.addChild(lamps, this.cast, new Sprite(this.fx.texture))
  }

  /**
   * 새 상태를 받는다. 자리가 바뀐 직원은 통로를 따라 걸어간다.
   * instant면 걷지 않고 바로 옮긴다(시각을 건너뛰었을 때).
   */
  update(snap: Snapshot, instant = false): void {
    const jump = instant || !this.snap || this.reducedMotion
    for (const { id } of STAFF) {
      const st = snap.staff[id]
      if (jump) delete this.bubbleStart[id]
      else if (st.status !== this.snap?.staff[id].status) this.bubbleStart[id] = this.t
      retarget(id, this.actors[id], placeOf(st), jump)
    }
    this.snap = snap
  }

  /** 색마다 한 번만 만든다. 상태가 바뀔 때마다 새로 만들면 재생이 돌수록 쌓인다. */
  private glowTexture(color: string): Texture {
    let tex = this.glowTextures.get(color)
    if (!tex) this.glowTextures.set(color, (tex = Texture.from(createGlow(30, color))))
    return tex
  }

  /** 창밖 풍경, 실내 밝기, 창으로 드는 빛, 전등 세기를 시각에 맞춘다. */
  private paintDaylight(t: number, desks: RoleId[], meeting: boolean, reviewing: boolean): void {
    const minute = this.minuteOfDay
    const d = daylight(minute)
    const skyKey = `${Math.floor(minute)}:${Math.floor(t * (d.stars > 0 ? PIXEL_FPS : 2))}`
    if (this.sky.key !== skyKey) {
      this.sky.key = skyKey
      paintSky(this.sky.painted.R, minute, t)
      this.sky.texture.source.update()
    }

    this.dim.tint = d.ambient
    this.dim.alpha = 1 - d.stars
    this.toneSprite.alpha = d.stars
    this.dusk.alpha = d.stars * 0.16
    this.beams.alpha = 1 - d.stars
    this.ceiling.alpha = 1 - d.stars
    this.lightSprite.alpha = d.lamp * d.lamp
    const lightKey = `${desks.join(',')}:${meeting}:${reviewing}`
    if (lightKey !== this.nightTone.key) {
      this.nightTone.key = lightKey
      paintNight(this.nightTone.painted, this.nightLights.painted, desks, meeting, reviewing)
      this.nightTone.texture.source.update()
      this.nightLights.texture.source.update()
    }
    paintNightDetails(this.fx.painted, desks, t, d.stars)

    if (this.beamKey === Math.floor(minute)) return
    this.beamKey = Math.floor(minute)
    // 해가 낮을수록 빛이 길게 눕고, 오전에는 오른쪽으로 오후에는 왼쪽으로 기운다
    const body = d.sun ?? d.moon
    const lean = body ? Math.round((0.5 - body.x) * 70) : 0
    const reach = body ? Math.round(26 + (1 - body.up) * 34) : 30
    this.beams.clear()
    for (const wx of [...WINDOW_XS, OWNER_WINDOW.x]) {
      const width = wx === OWNER_WINDOW.x ? OWNER_WINDOW.w : 44
      for (const [inset, alpha] of [[0, 0.5], [3, 1]] as const) {
        this.beams
          .poly([wx + inset, 54, wx + width - inset, 54, wx + width - inset + lean, 54 + reach - inset, wx + inset + lean, 54 + reach - inset])
          .fill({ color: d.beam, alpha: d.beamAlpha * alpha * 0.5 })
      }
    }
  }

  showOwner(action: OwnerAction | 'away'): void {
    this.ownerAction = action === 'away' ? 'leave' : action
    this.ownerElapsed = action === 'away' ? Infinity : 0
  }

  private frame = (ticker: Ticker): void => {
    const snap = this.snap
    if (!snap) return
    const dt = Math.min(0.1, ticker.deltaMS / 1000)
    if (!this.reducedMotion && !this.paused) this.t += dt
    const t = this.reducedMotion ? 0 : this.t
    const tick = Math.floor(t * PIXEL_FPS)
    const fx = this.fx.painted
    fx.clear()
    let reviewing = false
    let meeting = false
    const activeDesks: RoleId[] = []
    for (const { id } of STAFF) {
      const a = this.actors[id]
      if (!this.paused && !this.reducedMotion) stepActor(id, a, WALK_SPEED * dt * Math.max(1, this.speed * 0.75))
      if (a.moving) continue
      if (a.place === 'review') reviewing = true
      if (a.place === 'meeting') meeting = true
      if (a.place === 'desk' && DESK_GLOW[snap.staff[id].status]) activeDesks.push(id)
    }
    this.paintDaylight(t, activeDesks, meeting, reviewing)
    paintAmbient(fx.R, t, this.clock)
    paintOfficeDetails(fx.R, t)
    // 동작 줄이기를 해제하면 책상 동작만 재개하고 지난 출퇴근은 재생하지 않는다.
    if (this.reducedMotion) {
      if (this.ownerAction === 'arrive') this.ownerAction = 'work'
      this.ownerElapsed = this.ownerAction === 'leave' ? Infinity : 0
    } else if (!this.paused) this.ownerElapsed += dt
    paintOwner(fx, this.ownerImage, this.ownerAction, this.ownerElapsed)

    STAFF.forEach((s, i) => {
      const st = snap.staff[s.id]
      const a = this.actors[s.id]
      const sleepy = s.id === 'reviewer' && st.status === 'idle' && a.place === 'lounge' && !a.moving

      const larva = this.larvae[s.id]
      const pose = `${st.status}:${a.place}:${a.moving}:${tick}`
      if (larva.key !== pose) {
        larva.key = pose
        paintLarva(larva.ctx, larva.img, a, st.status, t, i, sleepy)
        larva.texture.source.update()
      }
      larva.node.position.set(Math.round(a.x), Math.round(a.y))
      larva.node.scale.x = a.dir
      larva.node.zIndex = a.y
      larva.node.alpha = st.status === 'unknown' ? 0.45 : 1
      const age = this.t - (this.bubbleStart[s.id] ?? -Infinity)
      paintBubble(fx.R, a, st.status, t, i, sleepy, age)

      const away = a.place !== 'desk' || a.moving
      const desk = this.desks[s.id]
      const key = `${st.status}:${away}:${tick}`
      if (desk.key !== key) {
        desk.key = key
        desk.painted.clear()
        const d = SPOTS[s.id].desk
        paintDesk(desk.painted.R, s, d.x + 13, d.y, st.status, away, t)
        desk.texture.source.update()
      }

      const color = away ? undefined : DESK_GLOW[st.status]
      const glow = this.deskGlow[s.id]
      glow.visible = !!color
      if (color && glow.label !== color) {
        glow.label = color
        glow.texture = this.glowTexture(color)
      }
      const waiting = st.status === 'waiting'
      glow.alpha = waiting && Math.floor(t * 2) % 2 === 0 ? 0.5 : 1
    })

    const benchKey = `${reviewing}:${reviewing ? tick : 0}`
    if (this.bench.key !== benchKey) {
      this.bench.key = benchKey
      this.bench.painted.clear()
      paintReviewBench(this.bench.painted.R, t, reviewing)
      this.bench.texture.source.update()
    }
    paintBreak(fx.R, this.actors, snap.staff, t)

    const busy = snap.main.status !== 'idle'
    this.boardGlow.visible = busy
    if (busy) {
      const { x, y, w, h } = BOARD_RECT
      const c = snap.main.status === 'done' ? '#F3D38C' : '#ADED84'
      fx.R(x, y, w, 1, c); fx.R(x, y + h - 1, w, 1, c); fx.R(x, y, 1, h, c); fx.R(x + w - 1, y, 1, h, c)
      if (snap.main.status !== 'done') fx.R(x + 10 + (Math.floor(t * 4) % 8) * 9, y + h - 7, 6, 1, '#2F6B45')
    }
    this.fx.texture.source.update()
    this.onFrame?.()
  }

  /**
   * 논리 좌표 (x, y)에서 보이는 직원. 위에 그려진 직원부터 스프라이트의 불투명 픽셀을 확인하고,
   * 픽셀이 없으면 몸 둘레의 넉넉한 상자로 고른다.
   */
  actorAt(x: number, y: number): RoleId | null {
    // 그리는 순서(y, 같으면 직원 순번)의 반대
    const front = STAFF.map((s) => s.id).reverse().sort((p, q) => this.actors[q].y - this.actors[p].y)
    const px = Math.floor(x)
    const py = Math.floor(y)
    for (const id of front) {
      const a = this.actors[id]
      const dx = px - Math.round(a.x)
      const lx = a.dir === 1 ? dx + 18 : -dx - 1 + 18
      const ly = py - Math.round(a.y) + 25
      if (lx < 0 || ly < 0 || lx >= LARVA_W || ly >= LARVA_H) continue
      if (this.larvae[id].ctx.getImageData(lx, ly, 1, 1).data[3] > 0) return id
    }
    return front.find((id) => {
      const a = this.actors[id]
      return Math.abs(x - (a.x + a.dir * 6)) <= 20 && y >= a.y - 26 && y <= a.y + 4
    }) ?? null
  }

  destroy(): void {
    this.app.destroy(true, { children: true, texture: true })
  }
}
