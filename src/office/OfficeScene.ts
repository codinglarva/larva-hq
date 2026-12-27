import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js'
import { BOARD_RECT, OFFICE_H, OFFICE_W, SPOTS } from '../assets/layout'
import { SPRITE_H, SPRITE_W, STAFF, type RoleId } from '../assets/staff'
import { placeOf } from '../domain/derive'
import type { Snapshot, Status } from '../domain/types'
import { paintBackground } from './paintBackground'
import { paintDesk, paintMeetingTable, paintReviewBench } from './paintFurniture'
import { createGlow, createPainted, type Painted } from './painter'

/** 책상 캔버스 안에서 책상 기준점이 놓이는 위치 */
const DESK_OX = 30
const DESK_OY = 41
const DESK_W = 82
const DESK_H = 52

const LAMPS = [86, 180, 274, 394]
const DESK_GLOW: Partial<Record<Status, string>> = {
  working: '#8fe07a30',
  done: '#f3d38c38',
  error: '#ff5a5a30',
  review: '#9bdcf630',
  waiting: '#ffb86b30',
}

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

export interface ActorPosition {
  x: number
  y: number
  dir: 1 | -1
}

interface Desk {
  painted: Painted
  texture: Texture
  key: string
}

/**
 * 사옥 장면. 480×280 논리 해상도로만 그리고, 확대는 캔버스 CSS 크기(정수 배율)에 맡긴다.
 * 이 클래스는 Snapshot만 알고 React나 데이터 출처를 모른다.
 */
export class OfficeScene {
  readonly app = new Application()
  private world = new Container()
  private light = new Container()
  private larvae = {} as Record<RoleId, Container>
  private desks = {} as Record<RoleId, Desk>
  private deskGlow = {} as Record<RoleId, Sprite>
  private boardFrame = new Graphics()
  private boardGlow!: Sprite
  private reviewGlow!: Sprite
  private bench!: Desk
  private positions = {} as Record<RoleId, ActorPosition>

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
    const sprites = await Promise.all(STAFF.map((s) => loadSprite(s.sprite)))

    const bg = createPainted(OFFICE_W, OFFICE_H)
    paintBackground(bg.R)
    this.app.stage.addChild(new Sprite(pixelTexture(bg.canvas)))

    this.world.sortableChildren = true
    this.app.stage.addChild(this.world, this.boardFrame)

    STAFF.forEach((s, i) => {
      const spot = SPOTS[s.id].desk
      const dx = spot.x + 13
      const painted = createPainted(DESK_W, DESK_H, dx - DESK_OX, spot.y - DESK_OY)
      const texture = pixelTexture(painted.canvas)
      const desk = new Sprite(texture)
      desk.position.set(dx - DESK_OX, spot.y - DESK_OY)
      desk.zIndex = spot.y - 1
      this.desks[s.id] = { painted, texture, key: '' }

      const larva = new Container()
      const shadow = new Graphics().rect(-14, -1, 30, 3).rect(-11, 2, 24, 1).fill({ color: 0x000000, alpha: 0.2 })
      const body = new Sprite(pixelTexture(sprites[i]))
      body.position.set(-17, -23)
      larva.addChild(shadow, body)
      this.larvae[s.id] = larva
      this.world.addChild(desk, larva)

      const glow = new Sprite(Texture.WHITE)
      glow.anchor.set(0.5)
      glow.position.set(spot.x + 44, spot.y - 20)
      glow.blendMode = 'add'
      this.deskGlow[s.id] = glow
    })

    const table = createPainted(34, 90, 378, 70)
    paintMeetingTable(table.R)
    const tableSprite = new Sprite(pixelTexture(table.canvas))
    tableSprite.position.set(378, 70)
    tableSprite.zIndex = 150
    const benchPainted = createPainted(36, 100, 378, 176)
    this.bench = { painted: benchPainted, texture: pixelTexture(benchPainted.canvas), key: '' }
    const benchSprite = new Sprite(this.bench.texture)
    benchSprite.position.set(378, 176)
    benchSprite.zIndex = 203
    this.world.addChild(tableSprite, benchSprite)

    this.buildLighting()
  }

  /** 전체를 살짝 어둡게 누른 뒤 조명 번짐을 더한다. 전등갓은 조명 위에 선명하게 남긴다. */
  private buildLighting(): void {
    const dim = new Graphics().rect(0, 0, OFFICE_W, OFFICE_H).fill('#b9c4c8')
    dim.blendMode = 'multiply'
    const glow = (x: number, y: number, r: number, color: string) => {
      const s = new Sprite(Texture.from(createGlow(r, color)))
      s.anchor.set(0.5)
      s.position.set(x, y)
      s.blendMode = 'add'
      return s
    }
    this.light.addChild(dim)
    for (const x of LAMPS.slice(0, 3)) this.light.addChild(glow(x, 96, 70, '#ffcf8a26'))
    this.light.addChild(glow(26, 222, 34, '#ffcf8a30'), glow(394, 108, 78, '#ffcf8a2e'), glow(130, 236, 90, '#ffcf8a24'))
    this.reviewGlow = glow(395, 228, 70, '#fff0b84a')
    this.boardGlow = glow(382, 24, 50, '#aded8426')
    this.light.addChild(this.reviewGlow, this.boardGlow)
    for (const s of STAFF) this.light.addChild(this.deskGlow[s.id])

    const lamps = new Graphics()
    for (const x of LAMPS) {
      lamps.rect(x, 0, 1, 10).fill('#0A1912')
      lamps.rect(x - 4, 10, 9, 3).fill('#2B4C39')
      lamps.rect(x - 5, 13, 11, 2).fill('#3F7353')
      lamps.rect(x - 2, 15, 5, 1).fill('#FFE9B0')
    }
    this.app.stage.addChild(this.light, lamps)
  }

  /** 상태를 장면에 반영한다. 지금은 이동 없이 제자리에 바로 놓는다. */
  update(snap: Snapshot): void {
    let reviewing = false
    for (const s of STAFF) {
      const st = snap.staff[s.id]
      const place = placeOf(st)
      const spot = SPOTS[s.id][place]
      if (place === 'review') reviewing = true
      this.positions[s.id] = { x: spot.x, y: spot.y, dir: spot.dir }

      const larva = this.larvae[s.id]
      larva.position.set(spot.x, spot.y)
      larva.scale.x = spot.dir
      larva.zIndex = spot.y
      larva.alpha = st.status === 'unknown' ? 0.45 : 1

      const away = place !== 'desk'
      const desk = this.desks[s.id]
      const key = `${st.status}:${away}`
      if (desk.key !== key) {
        desk.key = key
        desk.painted.clear()
        const d = SPOTS[s.id].desk
        paintDesk(desk.painted.R, s, d.x + 13, d.y, st.status, away, 0)
        desk.texture.source.update()
      }

      const glowColor = away ? undefined : DESK_GLOW[st.status]
      const glow = this.deskGlow[s.id]
      glow.visible = !!glowColor
      if (glowColor && glow.label !== glowColor) {
        glow.label = glowColor
        glow.texture = Texture.from(createGlow(30, glowColor))
      }
    }

    const benchKey = String(reviewing)
    if (this.bench.key !== benchKey) {
      this.bench.key = benchKey
      this.bench.painted.clear()
      paintReviewBench(this.bench.painted.R, 0, reviewing)
      this.bench.texture.source.update()
    }
    this.reviewGlow.alpha = reviewing ? 1 : 0.35

    const busy = snap.main.status !== 'idle'
    this.boardGlow.visible = busy
    this.boardFrame.clear()
    if (busy) {
      const { x, y, w, h } = BOARD_RECT
      const c = snap.main.status === 'done' ? '#F3D38C' : '#ADED84'
      this.boardFrame.rect(x, y, w, 1).rect(x, y + h - 1, w, 1).rect(x, y, 1, h).rect(x + w - 1, y, 1, h).fill(c)
    }
  }

  /** 이름표를 붙일 수 있도록 직원의 현재 논리 좌표를 돌려준다. */
  positionOf(id: RoleId): ActorPosition {
    return this.positions[id]
  }

  destroy(): void {
    this.app.destroy(true, { children: true, texture: true })
  }
}
