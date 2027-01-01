import { describe, expect, it } from 'vitest'
import { DOOR_Y, OWNER_SEAT, OWNER_WALL_X } from '../assets/layout'
import { WALK_SPEED } from './actors'
import { ownerPose, paintOwner, readingPose, type OwnerAction } from './paintOwner'
import type { Rect } from './painter'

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

  it('휴식 중에만 커피와 신문을 번갈아 들고, 지시나 Guide로 바뀌면 곧장 접는다', () => {
    const ctx = { save() {}, restore() {}, translate() {}, scale() {}, drawImage() {} }
    const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement
    const draw = (action: OwnerAction, t: number) => {
      const pixels: Parameters<Rect>[] = []
      paintOwner({ R: (...r) => pixels.push(r), canvas, clear() {} }, canvas, action, t)
      return pixels
    }
    const open = (action: OwnerAction, t: number) =>
      draw(action, t).some(([, , width, height]) => width === 28 && height === 17)
    expect(open('coffee', 2)).toBe(false)
    expect(open('coffee', 5)).toBe(true)
    const pageTop = (t: number) => Math.min(...draw('coffee', t).filter(([x]) => x > 540).map(([, y]) => y))
    expect(pageTop(8.1)).toBeLessThan(pageTop(5))
    expect(open('coffee', 13)).toBe(false)
    for (const action of ['arrive', 'direct', 'work', 'guide', 'leave'] as const) {
      expect(open(action, 5)).toBe(false)
    }
    expect(draw('leave', Infinity).some(([x]) => x >= OWNER_SEAT.x)).toBe(false)
  })

  it('휴식 중 산책은 통로만 따라 카페까지 다녀오며 실제 업무 신호가 우선이다', () => {
    for (let t = 25; t < 42; t += 0.1) {
      const pose = ownerPose('coffee', t)!
      expect(pose.x === OWNER_SEAT.x || pose.y === DOOR_Y).toBe(true)
    }
    expect(ownerPose('coffee', 32)).toMatchObject({ x: 261, y: DOOR_Y })
    expect(ownerPose('guide', 32)).toMatchObject({ ...OWNER_SEAT, walking: false })
    expect(ownerPose('coffee', 42)).toMatchObject({ ...OWNER_SEAT, walking: false })
  })

  it('이동 중 다른 시연을 선택하면 이전 동작이 남지 않는다', () => {
    expect(ownerPose('leave', 1)?.walking).toBe(true)
    for (const mode of ['work', 'guide', 'direct', 'coffee'] as const) {
      expect(ownerPose(mode, 0)).toEqual({ ...OWNER_SEAT, walking: false, dir: -1 })
    }
  })
})
