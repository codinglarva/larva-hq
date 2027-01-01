import { describe, expect, it } from 'vitest'
import { filterLog, headerStats, NO_FILTER, projectCards, snapshot, workSummary } from '../domain/derive'
import { statusCue } from '../domain/sound'
import type { SessionEvent, Status } from '../domain/types'
import { DONE_LINGER } from './live'

const e = (t: number, status: Status, session = 'a'): SessionEvent => ({
  t, status, session, role: 'implementer', project: 'p', stage: status === 'working' ? '구현' : undefined,
})
const projects = [{ id: 'p', name: 'p', desc: '' }]
const view = (events: SessionEvent[], now: number) => snapshot(events, projects, now, DONE_LINGER)
const frame = (events: SessionEvent[], now: number) => ({ staff: view(events, now).staff, active: true, period: 1 })

describe('실시간 직원 신호', () => {
  it('마지막 도구 신호 뒤 15분간 새 신호가 없으면 미확인으로 표시하고 근무 시간은 동결한다', () => {
    const events = [e(4, 'working'), e(1, 'working'), e(30, 'working')]
    const active = view(events, 18.99)
    expect(active.staff.implementer).toMatchObject({ status: 'working', since: 1 })
    const stale = view(events, 19)
    expect(stale.staff.implementer.status).toBe('unknown')
    expect(headerStats(stale).working).toBe(0)
    expect(workSummary(stale.past, 25).implementer).toEqual({ count: 1, minutes: 18 })
    expect(projectCards(stale, projects)[0].status).toBe('unknown')
    const back = view(events, 31)
    expect(back.staff.implementer.status).toBe('working')
    expect(workSummary(back.past, 31).implementer).toEqual({ count: 1, minutes: 19 })
    expect(back.past).toHaveLength(1)
    expect(back.past[0].t).toBe(1)
    expect(statusCue(frame(events, 29), frame(events, 31))).toBeUndefined()
    expect(events[1]).toEqual(e(1, 'working'))
  })
  it('검토 중 재확인은 근무일지, 재개와 최근 단계를 바꾸지 않는다', () => {
    const events: SessionEvent[] = [e(1, 'review'), e(3, 'waiting'), e(10, 'review'),
      { ...e(11, 'working', 'b'), role: 'analyst', stage: '기획' }, { ...e(13, 'review'), stage: '검증' }]
    const snap = view(events, 14)
    expect(snap.projects.p.stage).toBe('기획')
    expect(snap.staff.implementer.since).toBe(10)
    const rows = filterLog(snap.past, NO_FILTER)
    expect(rows.map(r => r.t)).toEqual([11, 10, 3, 1])
    expect(rows[1].resumed).toBe(true)
    expect(workSummary(snap.past, 14).implementer).toEqual({ count: 1, minutes: 6 })
  })
  it('종료 뒤 늦은 신호로 다시 출근하지 않고 미확인 공백도 더하지 않는다', () => {
    const events = [e(0, 'review'), e(45, 'done'), e(46, 'review')]
    expect(view(events, 46).staff.implementer.status).toBe('done')
    const after = view(events, 48)
    expect(after.staff.implementer.status).toBe('idle')
    expect(after.past.map(row => row.status)).toEqual(['review', 'done'])
    expect(workSummary(after.past, 48).implementer).toEqual({ count: 1, minutes: 15 })
  })
  it('같은 직원의 다른 호출이 정상일 때는 그 호출을 대표로 쓰고 대기는 따로 살린다', () => {
    const events = [e(1, 'working'), e(21, 'working', 'b'), e(22, 'waiting', 'b')]
    expect(view(events, 21).staff.implementer.sessions.map(s => s.status)).toEqual(['working', 'unknown'])
    expect(view(events, 42).staff.implementer.status).toBe('waiting')
    expect(view(events, 82).staff.implementer.status).toBe('unknown')
  })
  it('데모 기록과 모션에는 실제 시간 제한을 적용하지 않는다', () => {
    const demo = snapshot([e(1, 'working'), e(2, 'working')], projects, 90)
    expect(demo.staff.implementer.status).toBe('working')
    expect(demo.past).toHaveLength(2)
    expect(workSummary(demo.past, 90).implementer.minutes).toBe(89)
  })
})
