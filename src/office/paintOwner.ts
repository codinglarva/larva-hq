import { DOOR_Y, OWNER_SEAT, OWNER_WALL_X } from '../assets/layout'
import { WALK_SPEED } from './actors'
import type { Painted, Rect } from './painter'

/** 사장실에서만 재생하는 장면. 직원 상태나 근무일지와 연결하지 않는다. */
export const OWNER_ACTIONS = {
  arrive: '출근',
  work: '업무',
  direct: '업무 지시',
  guide: 'Guide 학습',
  coffee: '휴식',
  leave: '퇴근',
} as const
export type OwnerAction = keyof typeof OWNER_ACTIONS

const INK = '#0a1912'
const GOLD = '#edc477'
const PAPER = '#fff3ce'

/** 출입구에서 책상 앞까지 복도를 따라 걸은 뒤 의자에 앉는다. 퇴근은 역순이다. */
export function ownerPose(action: OwnerAction, elapsed: number) {
  const { x, y } = OWNER_SEAT
  const start = OWNER_WALL_X - 21
  const length = x - start + DOOR_Y - y
  const leaving = action === 'leave'
  const distance = elapsed * WALK_SPEED
  if (leaving && distance >= length) return null
  if (leaving || (action === 'arrive' && distance < length)) {
    const along = leaving ? length - distance : distance
    return {
      x: Math.min(x, Math.round(start + along)),
      y: DOOR_Y - Math.max(0, Math.round(start + along - x)),
      dir: leaving || start + along >= x ? -1 : 1,
      walking: true,
    }
  }
  return { x, y, dir: -1, walking: false }
}

export function paintOwnerDesk(R: Rect) {
  const { x, y } = OWNER_SEAT
  // 등받이와 서랍장
  R(x - 3, y - 20, 19, 27, INK)
  R(x - 2, y - 22, 16, 27, INK)
  R(x - 1, y - 21, 15, 25, '#386350')
  R(x - 1, y - 21, 15, 2, GOLD)
  R(x - 12, y, 29, 5, '#213a31')
  R(x - 10, y, 26, 2, '#c89c57')
  R(x - 6, y + 5, 19, 3, '#533621')
  const left = x - 66
  R(left + 1, y + 6, 59, 4, '#11241c55')
  R(left + 2, y - 5, 55, 11, '#482e23')
  for (const a of [left + 3, left + 52]) R(a, y + 6, 3, 3, '#543624')
  R(left + 3, y - 5, 53, 10, '#825233')
  R(left + 4, y - 3, 51, 7, '#6d412b')
  R(left, y - 12, 59, 10, '#573829')
  R(left, y - 13, 59, 9, '#cea16a')
  R(left + 1, y - 12, 57, 1, '#e8c68f')
  R(left, y - 5, 59, 1, '#f2cc80')
  R(left + 39, y - 2, 13, 5, '#3d2a1a')
  R(left + 40, y - 2, 11, 4, GOLD)
  for (const z of [left + 42, left + 46]) {
    R(z, y - 1, 3, 2, '#694729')
    R(z + 1, y - 1, 1, 2, GOLD)
  }
  // 초록 갓 스탠드, 책과 황동 장식
  R(left + 2, y - 10, 10, 2, INK)
  R(left + 3, y - 11, 8, 2, '#c79750')
  R(left + 6, y - 27, 2, 17, INK)
  R(left + 7, y - 26, 1, 14, '#ffdb90')
  R(left + 6, y - 28, 10, 2, INK)
  R(left + 14, y - 28, 2, 4, INK)
  R(left + 11, y - 25, 8, 3, '#162f23')
  R(left + 9, y - 22, 12, 3, '#162f23')
  R(left + 12, y - 24, 6, 3, '#539678')
  R(left + 10, y - 22, 10, 2, '#65a77b')
  R(left + 11, y - 19, 8, 1, '#ffd078')
  R(left + 13, y - 18, 4, 1, '#ffffc8')
  R(left + 16, y - 12, 10, 5, '#573829')
  R(left + 17, y - 12, 9, 3, PAPER)
  R(left + 17, y - 16, 10, 4, '#c56155')
  R(left + 18, y - 15, 8, 2, '#e1c699')
  R(left + 20, y - 20, 4, 4, GOLD)
  R(left + 19, y - 18, 6, 2, '#a96539')
}

function briefcase(R: Rect, x: number, y: number) {
  R(x, y, 11, 7, '#0a100e')
  R(x + 3, y - 3, 5, 3, '#0a100e')
  R(x + 4, y - 2, 3, 2, '#386350')
  R(x + 4, y - 3, 3, 1, '#515957')
  R(x + 1, y + 1, 9, 5, '#202523')
  R(x + 1, y + 1, 9, 2, '#414644')
  R(x + 3, y + 3, 4, 1, '#343837')
  R(x + 5, y + 3, 1, 1, '#bdc6b8')
}

function portrait(layer: Painted, img: HTMLCanvasElement, x: number, y: number, dir: number, action: OwnerAction, t: number) {
  const ctx = layer.canvas.getContext('2d')!
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(dir, 1)
  ctx.drawImage(img, -17, -23)
  // 30×20 프로필 픽셀 좌표로 넥타이 매듭과 눈을 움직인다.
  const R = layer.R
  ctx.translate(-15, -20)
  const adjust = action === 'direct' && t % 2 < 0.65
  const loose = action === 'guide'
  const knot = loose ? 15 : adjust ? 13 : 14
  R(20, knot, 2, 2, '#111716')
  R(18, knot + 1, 3, 2, '#111716')
  const tip = loose ? 18 : 16
  R(12, tip, 6, 2, '#111716')
  R(13, tip + 2, 4, 1, '#111716')
  R(14, tip + 1, 3, 1, '#3e4543')
  R(17, tip - 1, 2, 2, '#111716')
  if (adjust) {
    R(16, 13, 4, 2, '#52753d')
    R(16, 13, 3, 1, '#c6ec99')
  }
  if (t % 4.3 > 4.1) {
    R(25, 8, 2, 2, '#c6ec99')
    R(25, 10, 2, 1, INK)
  }
  ctx.restore()
}

/** 여섯 줄을 눈으로 따라간 후 한 장을 넘긴다. 책과 고개가 같은 박자를 쓴다. */
export function readingPose(t: number) {
  const beat = t % 4.2
  const line = Math.floor(beat / 0.6)
  if (line < 6) {
    return { line, column: Math.floor((beat - line * 0.6) * 8), turn: 0, nod: line % 3 === 2 ? 1 : 0 }
  }
  return { line: -1, column: 0, turn: (beat - 3.6) / 0.6, nod: -1 }
}

function deskAction(R: Rect, x: number, y: number, action: OwnerAction, t: number) {
  if (action === 'guide') {
    const a = x - 35, b = y - 15
    R(a - 1, b + 1, 20, 8, '#643b28')
    R(a, b, 18, 8, '#d9754b')
    for (const off of [0, 9]) {
      R(a + off, b - 1, 8, 7, PAPER)
      R(a + off + 1, b - 2, 6, 1, '#fffbe1')
      for (let i = 0; i < 3; i++) R(a + off + 1, b + i * 2, 5 - i, 1, '#c39a64')
    }
    R(a + 8, b, 1, 7, '#a76e40')
    R(a + 12, b + 4, 2, 5, '#e34f48')
    const { line, column, turn } = readingPose(t)
    if (line >= 0) {
      const left = a + 1 + (line >= 3 ? 9 : 0)
      R(left + Math.min(column, 4 - line % 3), b + (line % 3) * 2, 2, 1, '#508450')
    } else {
      // 책등을 축으로 오른쪽 종이 끝이 들렸다가 왼쪽 면에 내려앉는다.
      const edge = Math.round(8 * Math.cos(Math.PI * turn))
      const lift = Math.round(5 * Math.sin(Math.PI * turn))
      for (let i = 0; i <= 8; i++) {
        const px = a + 8 + Math.round(edge * i / 8)
        const py = b - 1 - Math.round(lift * i / 8)
        R(px, py, 1, 7, turn < 0.5 ? '#e6d2a8' : PAPER)
        R(px, py, 1, 1, '#fffbe1')
      }
    }
  } else if (action === 'coffee') {
    const sip = Math.max(0, Math.sin(t * 2))
    const a = x - 23 + Math.round(4 * sip), b = y - 15 - Math.round(2 * sip)
    R(x - 28, y - 10, 14, 2, '#e7e9da')
    R(a, b, 6, 5, PAPER)
    R(a + 1, b, 4, 2, '#65452f')
    R(a + 6, b + 1, 2, 2, PAPER)
    for (let i = 0; i < 2; i++) R(a + 1 + 3 * i, b - 2 - Math.floor((t + i * 0.7) % 1.2 * 4), 1, 2, '#fff9d5aa')
  } else {
    const a = x - 33, b = y - 20
    R(a, b, 12, 12, INK)
    R(a + 1, b + 1, 10, 10, '#bacecf')
    R(a + 2, b + 1, 9, 1, '#e3ebe0')
    R(a + 5, b + 5, 3, 3, PAPER)
    R(a + 7, b + 4, 1, 1, PAPER)
    R(a, b + 11, 19, 2, INK)
    R(a + 1, b + 11, 17, 1, '#dce4dc')
    if (action === 'direct') {
      R(x - 31, y - 36, 15, 12, INK)
      R(x - 30, y - 35, 13, 10, GOLD)
      R(x - 22, y - 25, 3, 3, GOLD)
      R(x - 21, y - 22, 2, 1, GOLD)
      R(x - 25, y - 34, 2, 5, INK)
      R(x - 25, y - 28, 2, 2, INK)
    } else {
      R(a + 13, b + 10+(Math.floor(t * 4) % 2), 4, 1, '#e3f7a5')
    }
  }
}

export function paintOwner(layer: Painted, img: HTMLCanvasElement, action: OwnerAction, t: number) {
  const { R } = layer
  const { x, y } = OWNER_SEAT
  const pose = ownerPose(action, t)
  if (!pose || pose.walking) {
    R(x - 33, y - 10, 18, 2, INK)
    R(x - 32, y - 11, 16, 2, '#bacecf')
    if (!pose) return
    const bob = Math.round(Math.sin(t * 14))
    R(pose.x - 14, pose.y, 30, 2, '#0a191255')
    portrait(layer, img, pose.x, pose.y + bob, pose.dir, action, t)
    briefcase(R, pose.x+(pose.dir === 1 ? 16 : -27), pose.y - 7 - bob)
    return
  }
  const nod = action === 'guide' ? readingPose(t).nod : action === 'work' && t % 3.5 > 3 ? 1 : 0
  portrait(layer, img, x, y + nod, -1, action, t)
  briefcase(R, x + 3, y + 4)
  deskAction(R, x, y, action, t)
}
