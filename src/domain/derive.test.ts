import { describe, expect, it } from 'vitest'
import { DEMO_EVENTS } from '../data/demoEvents'
import { DEMO_PROJECTS } from '../data/demoProjects'
import { NO_FILTER, attentionRoles, filterLog, formatClock, formatDuration, headerStats, placeOf, snapshot, workSummary } from './derive'
import type { SessionEvent } from './types'

const at = (t: number) => snapshot(DEMO_EVENTS, DEMO_PROJECTS, t)

describe('snapshot', () => {
  it('시작 시각에는 모두 대기 상태로 휴게 공간에 있다', () => {
    const s = at(0)
    expect(Object.values(s.staff).every((x) => x.status === 'idle')).toBe(true)
    expect(placeOf(s.staff.analyst)).toBe('lounge')
    expect(s.main.status).toBe('idle')
  })

  it('개발 선임이 대기 → 작업 → 입력 대기 → 검토 → 완료로 바뀐다', () => {
    expect(at(23).staff.implementer.status).toBe('idle')
    expect(at(25).staff.implementer.status).toBe('working')
    expect(at(31).staff.implementer.status).toBe('waiting')
    expect(at(43).staff.implementer.status).toBe('review')
    expect(placeOf(at(43).staff.implementer)).toBe('review')
    expect(at(84).staff.implementer.status).toBe('done')
  })

  it('회의 중에는 작업 상태로 회의 공간에 있다', () => {
    const st = at(10).staff.architect
    expect(st.status).toBe('working')
    expect(placeOf(st)).toBe('meeting')
  })

  it('같은 역할의 세션이 둘이면 직원은 한 명이고 세션 목록에 둘 다 남는다', () => {
    const st = at(45).staff.verifier
    expect(st.sessions.map((x) => x.session).sort()).toEqual(['verifier-a', 'verifier-b'])
    expect(at(57).staff.verifier.sessions).toHaveLength(1)
  })

  it('세션이 여러 개면 가장 급한 상태를 대표로 보여준다', () => {
    const ev: SessionEvent[] = [
      { t: 1, session: 'a', role: 'verifier', status: 'working', task: '작업' },
      { t: 2, session: 'b', role: 'verifier', status: 'error', task: '실패' },
      { t: 3, session: 'c', role: 'verifier', status: 'working', task: '나중 작업' },
    ]
    const st = snapshot(ev, [], 5).staff.verifier
    expect(st.status).toBe('error')
    expect(st.task).toBe('실패')
    expect(st.sessions).toHaveLength(3)
  })

  it('역할 없는 이벤트는 메인 세션 상태가 되고 직원 상태를 바꾸지 않는다', () => {
    const s = at(68)
    expect(s.main.status).toBe('working')
    expect(s.main.task).toContain('README')
    expect(at(80).main.status).toBe('idle')
    const only = snapshot([{ t: 1, session: 'main', role: null, status: 'working' }], [], 2)
    expect(Object.values(only.staff).every((x) => x.status === 'idle')).toBe(true)
  })

  it('시간순이 아닌 입력도 같은 결과를 낸다', () => {
    const shuffled = [...DEMO_EVENTS].reverse()
    expect(snapshot(shuffled, DEMO_PROJECTS, 60).staff).toEqual(at(60).staff)
  })

  it('프로젝트 단계와 담당 직원을 모은다', () => {
    const p = at(45).projects['selective-translate']
    expect(p.stage).toBe('리뷰')
    expect(p.members).toEqual(['implementer', 'reviewer'])
  })
})

describe('headerStats', () => {
  it('여섯 명이 세 칸에 빠짐없이 들어간다', () => {
    for (const t of [0, 10, 31, 45, 53, 68, 90, 130]) {
      const h = headerStats(at(t))
      expect(h.working + h.idle + h.attention).toBe(6)
    }
  })

  it('입력 대기는 확인 필요로 센다', () => {
    expect(headerStats(at(31)).attention).toBe(1)
  })
})

describe('formatClock', () => {
  it('09:00 기준 분을 시각으로 바꾼다', () => {
    expect(formatClock(0)).toBe('09:00')
    expect(formatClock(31.9)).toBe('09:31')
    expect(formatClock(132)).toBe('11:12')
  })
})

describe('workSummary', () => {
  it('작업·검토 구간의 시간만 더하고 재개한 세션은 한 건으로 센다', () => {
    // 개발 선임: 24~30 작업, 30~34 입력 대기, 34~42 작업, 42~45 검토
    const s = at(45)
    expect(workSummary(s.past, 45).implementer).toEqual({ count: 1, minutes: 6 + 8 + 3 })
  })

  it('같은 역할의 두 세션은 각각 더한다', () => {
    // QA 선임: a 세션 36~50, b 세션 40~50
    const s = at(50)
    expect(workSummary(s.past, 50).verifier).toEqual({ count: 2, minutes: 14 + 10 })
  })

  it('일한 적 없는 직원과 메인 세션은 0이다', () => {
    const s = at(2)
    expect(Object.values(workSummary(s.past, 2)).every((x) => x.count === 0 && x.minutes === 0)).toBe(true)
  })
})

describe('attentionRoles', () => {
  it('오류·입력 대기·상태 미확인 직원만 급한 순서로 준다', () => {
    expect(attentionRoles(at(31))).toEqual(['implementer'])
    expect(attentionRoles(at(45))).toEqual([])
    const events: SessionEvent[] = [
      { t: 1, session: 'a', role: 'analyst', status: 'unknown' },
      { t: 1, session: 'b', role: 'reviewer', status: 'error' },
      { t: 1, session: 'c', role: 'designer', status: 'working' },
    ]
    expect(attentionRoles(snapshot(events, [], 5))).toEqual(['reviewer', 'analyst'])
  })
})

describe('formatDuration', () => {
  it('분과 시간으로 적는다', () => {
    expect(formatDuration(0)).toBe('0분')
    expect(formatDuration(59.9)).toBe('59분')
    expect(formatDuration(60)).toBe('1시간')
    expect(formatDuration(65)).toBe('1시간 5분')
  })
})

describe('filterLog', () => {
  const past = at(132).past

  it('필터가 없으면 모든 기록을 최근 순으로 준다', () => {
    const rows = filterLog(past, NO_FILTER)
    expect(rows).toHaveLength(past.length)
    expect(rows[0].t).toBe(124)
    expect(rows.at(-1)?.t).toBe(1)
  })

  it('직원·상태·프로젝트 조건을 함께 건다', () => {
    const rows = filterLog(past, { who: 'verifier', status: 'working', project: 'apt-flow' })
    expect(rows.map((e) => e.t)).toEqual([82, 36])
  })

  it('메인 세션은 역할 없는 기록만 고른다', () => {
    const rows = filterLog(past, { ...NO_FILTER, who: 'main' })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((e) => e.role === null)).toBe(true)
  })

  it('프로젝트 없이 끝난 세션 기록은 그 세션의 프로젝트로 걸러진다', () => {
    const rows = filterLog(past, { who: 'verifier', status: 'idle', project: 'larva-hq' })
    expect(rows.map((e) => [e.t, e.session])).toEqual([[56, 'verifier-b']])
    expect(filterLog(past, { who: 'verifier', status: 'idle', project: 'apt-flow' }).map((e) => e.t)).toEqual([124])
  })

  it('맞는 기록이 없으면 빈 목록이다', () => {
    expect(filterLog(past, { who: 'reviewer', status: 'error', project: 'all' })).toEqual([])
  })
})
