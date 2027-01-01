import { expect, it } from 'vitest'
import { ROLE_IDS, type RoleId } from '../assets/staff'
import { snapshot } from '../domain/derive'
import { createActor, type Actor } from './actors'
import { paintBreak, sip } from './paintBreak'
import type { Rect } from './painter'

function lounge() {
  const actors = Object.fromEntries(ROLE_IDS.map((id) => [id, createActor(id)])) as Record<RoleId, Actor>
  const { staff } = snapshot([], [], 0)
  const draw = (t: number) => {
    const pixels: Parameters<Rect>[] = []
    paintBreak((...r) => pixels.push(r), actors, staff, t)
    return pixels
  }
  return { actors, staff, draw }
}

it('휴게실에 도착해야 커피를 들고 신호가 바뀌면 즉시 내려놓는다', () => {
  const { actors, staff, draw } = lounge()
  actors.designer.moving = true
  expect(sip(0)).toBe(0)
  expect(sip(2)).toBe(1)
  expect(sip(4)).toBe(0)
  expect(draw(2)[0][1]).toBeLessThan(draw(0)[0][1])
  actors.analyst.moving = true
  expect(draw(2)).toHaveLength(0)
  actors.analyst.moving = false
  for (const status of ['working', 'waiting', 'done', 'review', 'unknown', 'error'] as const) {
    staff.analyst.status = status
    expect(draw(2)).toHaveLength(0)
  }
})

it('휴식 중인 두 직원만 말풍선을 주고받고 자리를 비우면 대화가 끝난다', () => {
  const { actors, staff, draw } = lounge()
  actors.analyst.moving = true
  expect(draw(2).some((r) => r[4] === '#71462f')).toBe(true)
  expect(draw(4).some((r) => r[4] === '#da555b')).toBe(true)
  actors.architect.moving = true
  expect(draw(4)).toHaveLength(0)
  actors.architect.moving = false
  staff.designer.status = 'waiting'
  expect(draw(2)).toHaveLength(0)
})
