import type { Place } from '../domain/types'
import { STAFF, type RoleId } from './staff'

/** 사옥 장면의 논리 해상도. */
export const OFFICE_W = 640
export const OFFICE_H = 360

export interface Spot {
  x: number
  y: number
  /** 바라보는 방향. 1 = 오른쪽 */
  dir: 1 | -1
  /** 자리에서 중앙 통로까지 걸어 나가는 순서. 들어갈 때는 거꾸로 따라간다. */
  exit: { x: number; y: number }[]
}

const COLS = [40, 135, 230]
const ROWS = [118, 187]
const DESK_LANES = [107, 202, 298]
const DESK_AISLE_Y = 134
/** 중앙 가로 통로는 회의·검수 공간과 사장실 문을 잇는다. */
export const DOOR_Y = 217
export const PARTITION_X = 311
/** 칸막이가 서 있는 구간 [y, 높이]. */
export const PARTITION_SPANS: [number, number][] = [
  [60, 139],
  [235, 125],
]
export const OWNER_WALL_X = 481
export const OWNER_SEAT = { x: 586, y: 149 } as const

const REVIEW_LEFT: RoleId[] = ['implementer', 'designer', 'architect']
const REVIEW_RIGHT: RoleId[] = ['reviewer', 'analyst', 'verifier']
const SEAT_Y = [100, 141, 182]
const BENCH_Y = [267, 302, 337]
const LOUNGE_X = [48, 109, 169]
const LOUNGE_Y = [279, 331]

const aisle = (x: number) => ({ x, y: DOOR_Y })

/** 탁자 왼편은 칸막이 옆으로 빠지고 오른편은 곧장 중앙 통로로 나간다. */
function tableSpot(x: number, y: number, dir: 1 | -1): Spot {
  const lane = 330
  return { x, y, dir, exit: dir === 1 ? [{ x: lane, y }, aisle(lane)] : [aisle(x)] }
}

export const SPOTS = Object.fromEntries(
  STAFF.map((s, i) => {
    const c = i % 3
    const r = Math.floor(i / 3)
    const left = REVIEW_LEFT.indexOf(s.id)
    const right = REVIEW_RIGHT.indexOf(s.id)
    const lane = DESK_LANES[c]
    const spots: Record<Place, Spot> = {
      desk: {
        x: COLS[c],
        y: ROWS[r],
        dir: 1,
        // 위쪽 세 자리는 아래쪽 책상을 돌아 나간다.
        exit: r === 0 ? [{ x: COLS[c], y: DESK_AISLE_Y }, { x: lane, y: DESK_AISLE_Y }, aisle(lane)] : [aisle(COLS[c])],
      },
      lounge: { x: LOUNGE_X[c], y: LOUNGE_Y[r], dir: r === 0 && c === 2 ? -1 : 1, exit: [aisle(LOUNGE_X[c])] },
      meeting: r === 0 ? tableSpot(352, SEAT_Y[c], 1) : tableSpot(434, SEAT_Y[c], -1),
      review: left >= 0 ? tableSpot(350, BENCH_Y[left], 1) : tableSpot(438, BENCH_Y[right], -1),
    }
    return [s.id, spots]
  }),
) as Record<RoleId, Record<Place, Spot>>

/** 구역 라벨 위치 (논리 좌표) */
export const ZONES: { label: string; x: number; y: number }[] = [
  { label: '개인 책상', x: 14, y: 66 },
  { label: '회의 공간', x: 322, y: 54 },
  { label: '검수 공간', x: 322, y: 213 },
  { label: '휴게 공간', x: 32, y: 226 },
]

/** 메인 세션 상황판(화이트보드) 영역 */
export const BOARD_RECT = { x: 336, y: 6, w: 92, h: 36 }
