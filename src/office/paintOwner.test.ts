import { describe, expect, it } from 'vitest'
import { DOOR_Y, OWNER_SEAT, OWNER_WALL_X } from '../assets/layout'
import { WALK_SPEED } from './actors'
import { ownerPose, readingPose } from './paintOwner'

describe('사장실 동작 미리보기', () => {
  it('Guide에서 왼쪽과 오른쪽을 차례로 읽고 고개를 들어 책장을 넘긴다', () => {
    for (let line = 0; line < 6; line++) {
      const start = line * 0.6
      expect(readingPose(start + 0.01)).toMatchObject({ line, column: 0, turn: 0 })
      expect(readingPose(start + 0.52).column).toBeGreaterThan(0)
    }
    expect(readingPose(3.9)).toMatchObject({ line: -1, nod: -1 })
    expect(readingPose(3.9).turn).toBeCloseTo(0.5)
    expect(readingPose(4.2)).toEqual(readingPose(0))
  })

  it('출근과 퇴근 모두 중앙 통로에서만 사장실 문을 지난다', () => {
    const startX = ownerPose('arrive', 0)!.x
    const end = (OWNER_SEAT.x - startX + DOOR_Y - OWNER_SEAT.y) / WALK_SPEED
    expect(startX).toBeLessThan(OWNER_WALL_X)
    for (let t = 0.05; t < end; t += 0.05) {
      const { x, y } = ownerPose('arrive', t)!
      expect(y === DOOR_Y || x === OWNER_SEAT.x).toBe(true)
      expect(ownerPose('leave', end - t)).toMatchObject({ x, y, walking: true })
    }
  })

  it('동작 줄이기에서는 즉시 착석하거나 퇴장한다', () => {
    expect(ownerPose('arrive', Infinity)).toEqual(ownerPose('work', 0))
    expect(ownerPose('leave', Infinity)).toBeNull()
  })

  it('이동 중 다른 시연을 선택하면 이전 동작이 남지 않는다', () => {
    expect(ownerPose('leave', 1)?.walking).toBe(true)
    for (const mode of ['work', 'guide', 'direct', 'coffee'] as const) {
      expect(ownerPose(mode, 0)).toEqual({ ...OWNER_SEAT, walking: false, dir: -1 })
    }
  })
})
