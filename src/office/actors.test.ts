import { describe, expect, it } from 'vitest'
import {
  DOOR_Y, OFFICE_H, OFFICE_W, OWNER_SEAT, OWNER_WALL_X, PARTITION_SPANS, PARTITION_X, SPOTS,
} from '../assets/layout'
import { ROLE_IDS } from '../assets/staff'
import type { Place } from '../domain/types'
import { createActor, retarget, stepActor, type Actor, type Point } from './actors'

const PLACES: Place[] = ['desk', 'lounge', 'meeting', 'review']

function safePath(a: Actor) {
  let prev: Point = a
  for (const p of a.path) {
    if (p.x < 0 || p.x >= OWNER_WALL_X || p.y < 0 || p.y >= OFFICE_H) return false
    if (p.x !== prev.x && p.y !== prev.y) return false
    if (Math.min(prev.x, p.x) <= PARTITION_X && Math.max(prev.x, p.x) >= PARTITION_X) {
      if (p.y !== DOOR_Y || prev.y !== DOOR_Y) return false
    }
    prev = p
  }
  return true
}

describe('직원 이동', () => {
  it('사장실과 여섯 직원의 좌석을 나누고 칸막이 사이로 통로를 낸다', () => {
    expect([OFFICE_W, OFFICE_H]).toEqual([640, 360])
    expect(OWNER_SEAT.x).toBeGreaterThan(OWNER_WALL_X)
    expect(OWNER_SEAT.x).toBeLessThan(OFFICE_W)
    expect(OWNER_SEAT.y).toBeLessThan(OFFICE_H)
    for (const [y, height] of PARTITION_SPANS) expect(DOOR_Y < y || DOOR_Y >= y + height).toBe(true)
    for (const place of PLACES) {
      const seats = ROLE_IDS.map((id) => SPOTS[id][place])
      expect(new Set(seats.map(({ x, y }) => [x, y].join(','))).size).toBe(6)
      expect(seats.every((p) => p.x < OWNER_WALL_X)).toBe(true)
    }
  })

  it('어느 자리에서 어느 자리로 가든 목적지에 정확히 도착한다', () => {
    for (const id of ROLE_IDS)
      for (const from of PLACES)
        for (const to of PLACES) {
          if (from === to) continue
          const a = createActor(id, from)
          retarget(id, a, to, false)
          expect(a.moving).toBe(true)
          expect(safePath(a), `${id} ${from}→${to}`).toBe(true)
          for (let i = 0; i < 2000 && a.moving; i++) {
            const { x, y } = a
            stepActor(id, a, 1)
            expect(Math.abs(a.x - x) + Math.abs(a.y - y)).toBe(1)
          }
          const spot = SPOTS[id][to]
          expect({ x: a.x, y: a.y, dir: a.dir, moving: a.moving }).toEqual({ x: spot.x, y: spot.y, dir: spot.dir, moving: false })
        }
  })

  it('이동 중 어느 구간에서 방향을 바꿔도 통로를 따라가며 사장실과 벽을 침범하지 않는다', () => {
    for (const id of ROLE_IDS)
      for (const from of PLACES)
        for (const to of PLACES) {
          const a = createActor(id, from)
          retarget(id, a, to, false)
          for (let left = a.path.length; left > 0 && a.moving; left--) {
            // 각 직선 구간의 중간에서 새 지시를 두 번 연속 내린다.
            const next = a.path[0]
            const dist = Math.hypot(next.x - a.x, next.y - a.y)
            const b = { ...a, path: a.path.slice() }
            stepActor(id, b, dist / 2)
            for (const want of PLACES) {
              const rerouted = { ...b, path: b.path.slice() }
              retarget(id, rerouted, want, false)
              expect(safePath(rerouted), `${id} ${from}→${to}→${want}`).toBe(true)
              stepActor(id, rerouted, 2.5)
              retarget(id, rerouted, from, false)
              expect(safePath(rerouted), `${id} ${from}→${to}→${want}→${from}`).toBe(true)
              stepActor(id, rerouted, Infinity)
              expect(rerouted).toEqual(createActor(id, from))
            }
            stepActor(id, a, Math.max(1, dist))
          }
        }
  })

  it('instant면 걷지 않고 바로 옮긴다', () => {
    const a = createActor('analyst', 'lounge')
    retarget('analyst', a, 'meeting', true)
    expect(a.moving).toBe(false)
    expect([a.x, a.y]).toEqual([SPOTS.analyst.meeting.x, SPOTS.analyst.meeting.y])
  })

  it('출발 직후 요청이 끝나면 자리에서 멀어진 만큼만 되짚는다', () => {
    for (const id of ROLE_IDS) {
      for (const from of PLACES) {
        const to = from === 'lounge' ? 'desk' : 'lounge'
        const a = createActor(id, from)
        retarget(id, a, to, false)
        stepActor(id, a, 6)
        retarget(id, a, from, false)
        stepActor(id, a, 6)
        expect(a).toEqual(createActor(id, from))
      }
    }
  })

  it('중간에 돌아서도 책상을 우회하고 한 걸음으로 모퉁이에 닿아도 진행 방향을 바라본다', () => {
    const a = createActor('analyst', 'desk')
    retarget('analyst', a, 'lounge', false)
    stepActor('analyst', a, 26)
    retarget('analyst', a, 'desk', false)
    expect(safePath(a)).toBe(true)
    stepActor('analyst', a, 10)
    expect(a.dir).toBe(-1)
    stepActor('analyst', a, 16)
    expect(a).toEqual(createActor('analyst', 'desk'))
  })
})
