import { describe, expect, it } from 'vitest'
import { PARTITION_X, SPOTS } from '../assets/layout'
import { ROLE_IDS } from '../assets/staff'
import type { Place } from '../domain/types'
import { createActor, retarget, stepActor } from './actors'

const PLACES: Place[] = ['desk', 'lounge', 'meeting', 'review']

describe('직원 이동', () => {
  it('어느 자리에서 어느 자리로 가든 목적지에 정확히 도착한다', () => {
    for (const id of ROLE_IDS)
      for (const from of PLACES)
        for (const to of PLACES) {
          if (from === to) continue
          const a = createActor(id, from)
          retarget(id, a, to, false)
          expect(a.moving).toBe(true)
          for (let i = 0; i < 2000 && a.moving; i++) stepActor(id, a, 2)
          const spot = SPOTS[id][to]
          expect({ x: a.x, y: a.y, dir: a.dir, moving: a.moving }).toEqual({ x: spot.x, y: spot.y, dir: spot.dir, moving: false })
        }
  })

  it('가로나 세로로만 걷는다', () => {
    for (const id of ROLE_IDS)
      for (const from of PLACES)
        for (const to of PLACES) {
          if (from === to) continue
          const a = createActor(id, from)
          retarget(id, a, to, false)
          let prev = { x: a.x, y: a.y }
          while (a.moving) {
            stepActor(id, a, 1)
            expect(a.x === prev.x || a.y === prev.y, `${id} ${from}→${to}`).toBe(true)
            prev = { x: a.x, y: a.y }
          }
        }
  })

  it('칸막이는 트인 곳으로만 지난다', () => {
    for (const id of ROLE_IDS)
      for (const from of PLACES)
        for (const to of PLACES) {
          if (from === to) continue
          const a = createActor(id, from)
          retarget(id, a, to, false)
          let prev = a.x
          while (a.moving) {
            stepActor(id, a, 1)
            if (prev < PARTITION_X !== a.x < PARTITION_X) expect(a.y, `${id} ${from}→${to}`).toBeGreaterThan(164)
            if (prev < PARTITION_X !== a.x < PARTITION_X) expect(a.y, `${id} ${from}→${to}`).toBeLessThan(196)
            prev = a.x
          }
        }
  })

  it('걷는 도중 목적지가 바뀌면 그 자리에서 새 경로를 잡는다', () => {
    const a = createActor('verifier', 'lounge')
    retarget('verifier', a, 'review', false)
    for (let i = 0; i < 20; i++) stepActor('verifier', a, 2)
    expect(a.moving).toBe(true)
    retarget('verifier', a, 'desk', false)
    for (let i = 0; i < 2000 && a.moving; i++) stepActor('verifier', a, 2)
    expect([a.x, a.y]).toEqual([SPOTS.verifier.desk.x, SPOTS.verifier.desk.y])
  })

  it('instant면 걷지 않고 바로 옮긴다', () => {
    const a = createActor('analyst', 'lounge')
    retarget('analyst', a, 'meeting', true)
    expect(a.moving).toBe(false)
    expect([a.x, a.y]).toEqual([SPOTS.analyst.meeting.x, SPOTS.analyst.meeting.y])
  })
})
