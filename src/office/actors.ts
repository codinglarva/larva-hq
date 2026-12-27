import { AISLE_X, DOOR_Y, LANES, PARTITION_X, SPOTS, type Spot } from '../assets/layout'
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

/**
 * (ax, ay)에서 통로를 따라 자리 to까지 가는 경유점.
 * 책상을 가로지르지 않도록 세로 통로를 고르고, 칸막이는 트인 곳(DOOR_Y)으로만 지난다.
 */
function legs(ax: number, ay: number, to: Spot): Point[] {
  const end = [to.exit, { x: to.x, y: to.y }]
  const fromLeft = ax < PARTITION_X
  const toLeft = to.exit.x < PARTITION_X
  if (!fromLeft) {
    const door = { x: ax, y: DOOR_Y }
    if (!toLeft) return ay === to.exit.y ? end : [door, { x: to.exit.x, y: DOOR_Y }, ...end]
    return [door, { x: AISLE_X, y: DOOR_Y }, ...legs(AISLE_X, DOOR_Y, to)]
  }
  if (!toLeft) return [...lane(ay, AISLE_X, DOOR_Y), { x: to.exit.x, y: DOOR_Y }, ...end]
  if (ay === to.exit.y) return end
  // 아래쪽 통로 안에서는 세로 통로를 거치지 않고 바로 꺾는다
  if (ay >= 178 && to.exit.y >= 178) return [{ x: to.exit.x, y: ay }, ...end]
  const cost = (v: number) => Math.abs(ax - v) + Math.abs(to.exit.x - v)
  return [...lane(ay, LANES.reduce((best, v) => (cost(v) < cost(best) ? v : best)), to.exit.y), ...end]
}

/** 세로 통로 x로 옮겨 가 y 높이까지 걷는다 */
function lane(ay: number, x: number, y: number): Point[] {
  return [{ x, y: ay }, { x, y }]
}

/** 가야 할 자리가 바뀌면 경로를 새로 잡는다. instant면 걷지 않고 바로 옮긴다. */
export function retarget(id: RoleId, a: Actor, want: Place, instant: boolean): void {
  if (want === a.place && !instant) return
  const to = SPOTS[id][want]
  if (instant) {
    Object.assign(a, { x: to.x, y: to.y, dir: to.dir, place: want, path: [], moving: false })
    return
  }
  const from = SPOTS[id][a.place]
  a.path = a.moving ? legs(a.x, a.y, to) : [from.exit, ...legs(from.exit.x, from.exit.y, to)]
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
    if (d <= left) {
      a.x = p.x
      a.y = p.y
      left -= d
      a.path.shift()
    } else {
      a.x += (dx / d) * left
      a.y += (dy / d) * left
      if (Math.abs(dx) > 0.5) a.dir = dx > 0 ? 1 : -1
      left = 0
    }
  }
  if (!a.path.length) {
    a.moving = false
    a.dir = SPOTS[id][a.place].dir
  }
}
