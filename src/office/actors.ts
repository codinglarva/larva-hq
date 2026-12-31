import { DOOR_Y, SPOTS, type Spot } from '../assets/layout'
import type { RoleId } from '../assets/staff'
import type { Place } from '../domain/types'

export interface Point {
  x: number
  y: number
}

/** 사옥 안에서 직원 한 명의 위치와 이동 상태 */
export interface Actor extends Point {
  dir: 1 | -1
  /** 가려는(또는 도착한) 자리 */
  place: Place
  path: Point[]
  moving: boolean
}

/** 걷는 속도 (논리 픽셀/초) */
export const WALK_SPEED = 62

export function createActor(id: RoleId, place: Place = 'lounge'): Actor {
  const p = SPOTS[id][place]
  return { x: p.x, y: p.y, dir: p.dir, place, path: [], moving: false }
}

/** 이동 도중 지시가 바뀌어도 새 길을 직선으로 뚫지 않고 기존 통로를 타고 나온다. */
function toAisle(a: Actor, from: Spot): Point[] {
  if (!a.moving) return from.exit
  if (a.y === DOOR_Y) return []
  const aisle = a.path.findIndex((p) => p.y === DOOR_Y)
  // 나가는 중이면 다음 통로까지만 원래 경로를 유지한다.
  if (aisle >= 0) return a.path.slice(0, aisle + 1)
  // 들어가는 중이면 지나온 경유점들을 되짚는다. path의 마지막 한 점은 자리다.
  return from.exit.slice(a.path.length - 1)
}

/** 가야 할 자리가 바뀌면 경로를 새로 잡는다. instant면 걷지 않고 바로 옮긴다. */
export function retarget(id: RoleId, a: Actor, want: Place, instant: boolean): void {
  if (want === a.place && !instant) return
  const to = SPOTS[id][want]
  if (instant || (a.x === to.x && a.y === to.y)) {
    Object.assign(a, { x: to.x, y: to.y, dir: to.dir, place: want, path: [], moving: false })
    return
  }
  const from = SPOTS[id][a.place]
  const entry = [...to.exit.slice().reverse(), { x: to.x, y: to.y }]
  // 짧은 요청이 끝나 방금 떠난 자리로 돌아간다면 현재 통로에서 바로 돌아선다.
  // 가구를 가로지르지 않도록 실제 진입 경로 위에 있을 때만 앞 구간을 생략한다.
  const join = a.moving ? entry.findIndex((p, i) => {
    if (i === 0) return false
    const prev = entry[i - 1]
    return (a.x - prev.x) * (a.x - p.x) <= 0 && (a.y - prev.y) * (a.y - p.y) <= 0
  }) : -1
  a.path = join < 0 ? [...toAisle(a, from), ...entry] : entry.slice(join)
  a.moving = true
  a.place = want
}

/** 경로를 따라 dist만큼 걷는다. */
export function stepActor(id: RoleId, a: Actor, dist: number): void {
  if (!a.moving) return
  let left = dist
  while (left > 0 && a.path.length) {
    const p = a.path[0]
    const dx = p.x - a.x
    const dy = p.y - a.y
    const d = Math.hypot(dx, dy)
    if (dx !== 0) a.dir = dx > 0 ? 1 : -1
    if (d <= left) {
      a.x = p.x
      a.y = p.y
      left -= d
      a.path.shift()
    } else {
      a.x += (dx / d) * left
      a.y += (dy / d) * left
      left = 0
    }
  }
  if (!a.path.length) {
    a.moving = false
    a.dir = SPOTS[id][a.place].dir
  }
}
