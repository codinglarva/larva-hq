import type { Place } from '../domain/types'
import { STAFF, type RoleId } from './staff'

/** 사옥 장면의 논리 해상도. 화면에는 정수 배율로만 확대한다. */
export const OFFICE_W = 480
export const OFFICE_H = 280

export interface Spot {
  x: number
  y: number
  /** 바라보는 방향. 1 = 오른쪽 */
  dir: 1 | -1
  /** 자리를 드나들 때 거치는 통로 지점 */
  exit: { x: number; y: number }
}

const COLS = [40, 134, 228]
const ROWS = [110, 166]
export const AISLE_Y = 194
export const AISLE_X = 306
/** 세로 통로의 x 좌표 */
export const LANES = [107, 206, AISLE_X]
/** 책상 구역과 회의·검수 공간을 가르는 칸막이. DOOR_Y 높이에만 트여 있다. */
export const PARTITION_X = 311
/** 칸막이가 서 있는 구간 [y, 높이]. paintBackground의 칸막이와 같은 자리다. */
export const PARTITION_SPANS: [number, number][] = [
  [60, 104],
  [196, 84],
]
export const DOOR_Y = 180
/** 회의·검수 공간 안쪽 세로 통로 */
export const ROOM_LANE_X = 322

const REVIEW_LEFT: RoleId[] = ['implementer', 'designer', 'architect']
const REVIEW_RIGHT: RoleId[] = ['reviewer', 'analyst', 'verifier']
const SEAT_Y = [90, 119, 148]
const BENCH_Y = [220, 244, 268]
const LOUNGE_X = [58, 128, 198]
const LOUNGE_Y = [238, 264]

export const SPOTS = Object.fromEntries(
  STAFF.map((s, i) => {
    const c = i % 3
    const r = Math.floor(i / 3)
    const left = REVIEW_LEFT.indexOf(s.id)
    const right = REVIEW_RIGHT.indexOf(s.id)
    const spots: Record<Place, Spot> = {
      desk: { x: COLS[c], y: ROWS[r], dir: 1, exit: { x: COLS[c], y: ROWS[r] + 14 } },
      lounge: { x: LOUNGE_X[c], y: LOUNGE_Y[r], dir: r === 0 && c === 2 ? -1 : 1, exit: { x: LOUNGE_X[c], y: AISLE_Y } },
      meeting:
        r === 0
          ? { x: 352, y: SEAT_Y[c], dir: 1, exit: { x: ROOM_LANE_X, y: SEAT_Y[c] } }
          : { x: 434, y: SEAT_Y[c], dir: -1, exit: { x: 434, y: 172 } },
      review:
        left >= 0
          ? { x: 350, y: BENCH_Y[left], dir: 1, exit: { x: ROOM_LANE_X, y: BENCH_Y[left] } }
          : { x: 438, y: BENCH_Y[right], dir: -1, exit: { x: 438, y: 184 } },
    }
    return [s.id, spots]
  }),
) as Record<RoleId, Record<Place, Spot>>

/** 구역 라벨 위치 (논리 좌표) */
export const ZONES: { label: string; x: number; y: number }[] = [
  { label: '개인 책상', x: 14, y: 58 },
  { label: '회의 공간', x: 322, y: 155 },
  { label: '검수 공간', x: 322, y: 267 },
  { label: '휴게 공간', x: 20, y: 200 },
]

/** 메인 세션 상황판(화이트보드) 영역 */
export const BOARD_RECT = { x: 336, y: 6, w: 92, h: 36 }
