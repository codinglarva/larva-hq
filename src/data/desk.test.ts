import { expect, it } from 'vitest'
import type { SessionEvent } from '../domain/types'
import { snapshot } from '../domain/derive'
import { dayBase, DONE_LINGER } from './live'
import { awaySummary, makeReel, reelTime, timeOnReel, stamp, editionDay } from './desk'
import { ownerAt } from './owner'

const base = dayBase(Date.parse('2027-01-01T00:00:00Z'))
const ms = (t: number) => base + t * 60_000
const e = (t: number, status: SessionEvent['status'], session = 'a'): SessionEvent =>
  ({ t, session, role: 'analyst', status, project: 'p' })
const events = [e(1, 'working'), e(4, 'working'), e(20, 'done'), e(21, 'working'), e(22, 'done'),
  { ...e(30, 'waiting', 'b'), role: 'designer' as const }]
const view = (time: number) => snapshot(events, [], time, DONE_LINGER)

it('자리 비운 동안의 완료를 중복 없이 세고 지금 남은 요청을 표시한다', () => {
  expect(awaySummary(view(31), base, ms(2), ms(31))).toEqual({ count: 1, urgent: ['designer'] })
  expect(awaySummary(view(31), base, ms(20), ms(30))?.count).toBe(0)
  expect(awaySummary(view(31), base, ms(-541), ms(31))).toBeNull()
  expect(awaySummary(view(31), base, ms(50), ms(31))).toBeNull()
  expect(awaySummary(view(100), base, ms(25), ms(100))).toBeNull()
  expect(awaySummary(view(31), base, ms(2), ms(5))).toBeNull()
  expect(awaySummary(view(31), base, ms(30), ms(31))).toBeNull()
})
it('한국 자정과 오전 시각도 정확히 표시한다', () => {
  expect(stamp(-540)).toBe('00:00:00')
  expect(stamp(-0.5)).toBe('08:59:30')
  expect(editionDay(ms(-540))).toBe('2027-01-01')
  expect(editionDay(ms(-541))).toBe('2026-12-31')
})
it('당일 사장님과 직원 기록만 사용하며 압축과 정속에서 모든 전환 시각으로 되돌아갈 수 있다', () => {
  const owner = [{ role: 'owner', session: 'o', at: ms(-45), status: 'guide' }, { role: 'owner', session: 'o', at: ms(-5), status: 'done' }]
  const reel = makeReel(base, 31, [...events, e(40, 'done')], [...owner, { ...owner[0], at: ms(-541) }])
  expect(reel.marks.map(m => m.t)).toEqual([-45, -5, 1, 20, 30])
  expect(reel.marks[0].role === 'owner' && reel.marks[0].guide).toBe(true)
  expect(ownerAt(reel.owner, ms(-45))).toBe('guide')
  expect(reelTime(reel, 0, true)).toBe(-45)
  expect(reelTime(reel, 60, false)).toBe(-44)
  expect(reelTime(reel, 1e6, true)).toBe(31)
  for (const mark of reel.marks) {
    for (const compact of [false, true]) expect(reelTime(reel, timeOnReel(reel, mark.t, compact), compact)).toBeCloseTo(mark.t)
  }
  expect(timeOnReel(reel, 31, true)).toBeLessThan(20)
  expect(snapshot(reel.events, [], 19.5, DONE_LINGER).staff.analyst.status).toBe('unknown')
  expect(snapshot(reel.events, [], 4, DONE_LINGER).staff.analyst.lastSignal).toBe(4)
})
it('신호가 없거나 하나뿐이어도 재생 구간이 유효하다', () => {
  expect(makeReel(base, 10, [], []).marks).toHaveLength(0)
  const reel = makeReel(base, 5, [e(5, 'working')], [])
  expect(reelTime(reel, 20, true)).toBe(5)
  expect(timeOnReel(reel, 5, true)).toBe(0)
})
