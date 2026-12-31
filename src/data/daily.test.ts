import { expect, it } from 'vitest'
import type { SessionEvent } from '../domain/types'
import { activityTable, todayCounts, type DailyRow } from './daily'
import { dayBase } from './live'
import type { WireEvent } from './source'

const owner = (session: string, status: string): WireEvent => ({ at: 0, role: 'owner', status, session, project: null })
const staff = (session: string, role: SessionEvent['role'], status: SessionEvent['status']): SessionEvent => ({ t: 0, session, status, role })

it('요청별 한 건, 참여한 역할별 한 세션으로 세며 같은 날 재개·종료는 더하지 않는다', () => {
  const current = todayCounts([
    staff('a', 'analyst', 'working'), staff('b', 'architect', 'working'),
    staff('c', 'verifier', 'review'), staff('c', 'verifier', 'waiting'), staff('c', 'verifier', 'review'),
    staff('d', 'reviewer', 'done'),
  ], 1, [owner('a', 'guide'), owner('a', 'done'), owner('a', 'guide'), owner('z', 'done')])
  expect(current).toEqual({ owner: 1, guide: 1, analyst: 1, architect: 1, verifier: 1, reviewer: 0, designer: 0, implementer: 0 })
})

it('한국 자정 기준 마감된 날짜와 오늘을 중복 없이 합치며 활동 없는 날도 유지한다', () => {
  const day = new Date(dayBase(Date.parse('2026-12-31T15:00:00Z'))).toISOString().slice(0, 10)
  const past: DailyRow[] = [
    { day: '2026-12-30', role: 'owner', activity_count: 0, guide_count: 0 },
    { day: '2026-12-31', role: 'owner', activity_count: 3, guide_count: 2 },
    { day: '2026-12-31', role: 'analyst', activity_count: 4, guide_count: 0 },
    { day: '2027-01-01', role: 'owner', activity_count: 100, guide_count: 0 },
  ]
  const result = activityTable([...past, ...past], day, todayCounts([], 1, [owner('b', 'working')]))
  expect(result.days).toEqual(['2027-01-01', '2026-12-31', '2026-12-30'])
  expect(result.totals).toMatchObject({ owner: 4, guide: 2, analyst: 4 })
  expect(result.counts.map((c) => c.owner)).toEqual([1, 3, 0])
})
