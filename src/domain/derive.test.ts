import { describe, expect, it } from 'vitest'
import { DEMO_EVENTS } from '../data/demoEvents'
import { DEMO_PROJECTS } from '../data/demoProjects'
import { formatClock, headerStats, placeOf, snapshot } from './derive'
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
