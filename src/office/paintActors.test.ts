import { expect, it } from 'vitest'
import { SPRITE_W, STAFF } from '../assets/staff'
import type { Status } from '../domain/types'
import { createActor } from './actors'
import { paintLarva } from './paintActors'
import { paintDesk } from './paintFurniture'

/** 한 줄씩 그리든 묶어 그리든 원본 각 열의 높이 변화를 읽는다. */
function frame(status: Status, t: number, moving = false, idx = 0) {
  const heights = Array<number>(SPRITE_W).fill(NaN)
  const ctx: Pick<CanvasRenderingContext2D, 'clearRect' | 'drawImage'> = {
    clearRect() {},
    drawImage(_: unknown, ...[x, , w, , , dy]: number[]) {
      heights.fill(dy - 2, x, x + w)
    },
  }
  const actor = { ...createActor(STAFF[idx].id, status === 'review' ? 'review' : 'desk'), moving }
  paintLarva(ctx as CanvasRenderingContext2D, {} as HTMLCanvasElement, actor, status, t, idx, false)
  return heights
}

const times = Array.from({ length: 100 }, (_, i) => i / 20)

it('입력 대기 때 실제 얼굴이 한 픽셀 들렸다가 내려온다', () => {
  const eye = times.map((t) => frame('waiting', t)[27])
  expect(new Set(eye)).toEqual(new Set([0, -1]))
})

it('걸음의 박자는 직원마다 다르고 머리와 모자는 흔들리지 않는다', () => {
  const walk = (idx: number) => times.map((t) => frame('working', t, true, idx))
  const steps = walk(0)
  expect(steps).not.toEqual(walk(1))
  for (const row of steps) {
    expect(row.slice(19, 32).every((dy) => dy === 0)).toBe(true)
    expect(row.every((dy) => Math.abs(dy) <= 1)).toBe(true)
  }
  expect(steps.some((row) => row[5] !== row[15])).toBe(true)
})

it('타이핑에는 짧은 연타와 한 박자 쉬는 구간이 있다', () => {
  const dev = STAFF.findIndex((s) => s.id === 'implementer')
  const head = times.map((t) => frame('working', t, false, dev)[27])
  const taps = times.filter((_, i) => head[i] === 1 && head[i - 1] !== 1)
  const gaps = taps.slice(1).map((t, i) => t - taps[i])
  expect(Math.min(...gaps)).toBeLessThan(0.6)
  expect(Math.max(...gaps)).toBeGreaterThan(1)
})

it('직원별로 다른 몸짓을 쓰고 얼굴과 모자는 함께 움직인다', () => {
  const gestures = STAFF.map((_, i) => new Set(times.map((t) => {
    const row = frame('working', t, false, i)
    expect(row.slice(19, 32).every((dy) => dy === row[27])).toBe(true)
    expect(row.every((dy) => Math.abs(dy) <= 1)).toBe(true)
    return [row[5], row[12], row[27]].join(',')
  })))
  const poses = gestures.map((g) => [...g].sort().join('|'))
  expect(new Set(poses).size).toBe(STAFF.length)
})

it('QA와 리뷰어는 실제 훅이 보내는 검토 상태에서도 각자의 몸짓을 유지한다', () => {
  for (const id of ['verifier', 'reviewer']) {
    const idx = STAFF.findIndex((s) => s.id === id)
    const gesture = (status: Status) => times.map((t) => frame(status, t, false, idx))
    expect(gesture('review')).toEqual(gesture('working'))
  }
})

it('여섯 모니터의 화면은 각자 변하고, 자리를 비우거나 다른 상태일 때는 공통 표시로 돌아간다', () => {
  function screens(t: number, status: Status, away: boolean) {
    return STAFF.map((s) => {
      const pixels: string[] = []
      paintDesk((x, y, w, h, color) => {
        // (25, -26)부터 14×11인 모니터 안에 최종적으로 보이는 색만 비교한다.
        for (let row = Math.max(y, -26); row < Math.min(y + h, -15); row++) {
          for (let col = Math.max(x, 25); col < Math.min(x + w, 39); col++) {
            pixels[(row + 26) * 14 + col - 25] = color
          }
        }
      }, s, 0, 0, status, away, t)
      return pixels.join('|')
    })
  }
  const sequence = times.map((t) => screens(t, 'working', false))
  expect(new Set(sequence[0]).size).toBe(STAFF.length)
  STAFF.forEach((_, i) => expect(new Set(sequence.map((step) => step[i])).size).toBeGreaterThan(1))
  expect(new Set(screens(1, 'working', true)).size).toBe(1)
  expect(new Set(screens(1, 'waiting', false)).size).toBe(1)
})
