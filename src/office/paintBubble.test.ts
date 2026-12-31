import { expect, it } from 'vitest'
import type { Status } from '../domain/types'
import { createActor, type Actor } from './actors'
import { paintBubble } from './paintActors'
import type { Rect } from './painter'

function render(status: Status, age = Infinity, actor: Actor = createActor('analyst', 'desk'), t = 0) {
  const pixels = new Map<number, string>()
  const draw: Rect = (x, y, w, h, color) => {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) pixels.set((y + dy) * 640 + x + dx, color)
  }
  paintBubble(draw, actor, status, t, 0, false, age)
  return pixels
}

it('상태마다 색에 의존하지 않고 다른 기호를 쓴다. 휴식 중에는 기호를 숨긴다', () => {
  const markers = {
    working: '#214324', review: '#153F59', waiting: '#60320C', error: '#6B191E', done: '#104A3B', unknown: '#364C45',
  } as const
  const shapes = Object.entries(markers).map(([status, ink]) => {
    const shape = [...render(status as Status)].filter(([, c]) => c === ink).map(([p]) => p)
    expect(shape.length).toBeGreaterThan(10)
    return shape.join(',')
  })
  expect(new Set(shapes).size).toBe(6)
  expect(render('idle').size).toBe(0)
})

it('상태가 바뀌면 한 번 뛰어오르고 오류와 입력 대기 기호는 깜빡이지 않는다', () => {
  for (const status of ['error', 'waiting'] as const) {
    const still = render(status)
    const pop = render(status, 0.23)
    expect(Math.min(...pop.keys())).toBeLessThan(Math.min(...still.keys()))
    expect([...pop.values()]).toContain('#FFF6B6')
    for (const t of [1, 1.25, 2.7, 6.4]) expect(render(status, t, undefined, t)).toEqual(still)
  }
})

it('이동하는 직원에게도 기호를 표시하고 검수대의 앞뒤 직원 얼굴과 겹치지 않는다', () => {
  for (const [front, back] of [['verifier', 'analyst'], ['architect', 'designer']] as const) {
    const lower = createActor(front, 'review')
    const upper = createActor(back, 'review')
    expect(render('review', 0, { ...lower, moving: true }).size).toBeGreaterThan(0)
    for (const age of [0, 0.23, 0.55, Infinity]) {
      for (const point of render('review', age, lower).keys()) {
        const x = point % 640, y = Math.floor(point / 640)
        for (const actor of [lower, upper]) {
          const coversFace = Math.abs(x - actor.x) <= 15 && y >= actor.y - 22 && y <= actor.y
          expect(coversFace).toBe(false)
        }
      }
    }
  }
})
