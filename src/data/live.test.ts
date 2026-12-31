import { describe, expect, it } from 'vitest'
import { snapshot } from '../domain/derive'
import { DONE_LINGER, dayBase, fromWire, projectLabels, projectsOf, todayEvents } from './live'

const base = dayBase(new Date(2026, 11, 28, 14, 0).getTime())
const at = (min: number) => base + min * 60000
const w = (min: number, session: string, role: string, status: string, project?: string) => ({ at: at(min), session, role, status, project })

describe('한국 시각 기준 하루', () => {
  it('기기 시간대와 무관하게 한국 날짜의 09:00을 돌려준다', () => {
    const nine = Date.parse('2026-12-29T09:00:00+09:00')
    expect(dayBase(Date.parse('2026-12-29T00:00:00+09:00'))).toBe(nine)
    expect(dayBase(Date.parse('2026-12-29T23:59:59+09:00'))).toBe(nine)
    expect(dayBase(Date.parse('2026-12-28T23:59:59+09:00'))).toBe(nine - 86400000)
  })
})

describe('실시간 기록 변환', () => {
  it('초 단위 시각을 09:00 기준 소수 분으로 바꾼다', () => {
    expect(fromWire({ at: base + 90_000, session: 's', role: 'implementer', status: 'working' }, base)?.t).toBe(1.5)
  })

  it('여섯 역할이 아니거나 모르는 상태면 버린다', () => {
    expect(fromWire(w(1, 's', 'main', 'working'), base)).toBeNull()
    expect(fromWire(w(1, 's', '', 'working'), base)).toBeNull()
    expect(fromWire(w(1, 's', 'verifier', 'sleeping'), base)).toBeNull()
  })

  it('작업 내용 대신 상태 문구를 넣고, 일하는 역할로 단계를 정한다', () => {
    const e = fromWire(w(1, 's', 'verifier', 'review', 'larva-hq'), base)!
    expect(e.task).toBe('검토')
    expect(e.stage).toBe('검증')
    expect(fromWire(w(2, 's', 'verifier', 'done', 'larva-hq'), base)!.stage).toBeUndefined()
  })

  it('오늘 기록만 시간순으로 남긴다', () => {
    const list = todayEvents([w(5, 'b', 'analyst', 'working'), w(-24 * 60, 'old', 'analyst', 'working'), w(1, 'a', 'analyst', 'working')], base)
    expect(list.map((e) => e.session)).toEqual(['a', 'b'])
  })

  it('기록에 나온 별칭으로 프로젝트 목록을 만든다', () => {
    const list = todayEvents([w(1, 'a', 'analyst', 'working', 'larva-hq'), w(2, 'b', 'verifier', 'review', 'larva-hq'), w(3, 'c', 'verifier', 'review')], base)
    expect(projectsOf(list)).toEqual([{ id: 'larva-hq', name: 'larva-hq', desc: '' }])
  })
})

describe('프로젝트 표시 이름', () => {
  const a = 'gh1_a7f2c891e302bf45d86c2ea4179eb321'
  const b = 'gl1_c920c891e302bf45d86c2ea4179eb321'
  const c = 'lo1_a7f2000000000000000000000000beef'

  it('익명 ID는 종류와 앞 네 자리로, 그 밖의 값은 그대로 보인다', () => {
    const labels = projectLabels([a, b, c, '비공개 프로젝트', 'larva-hq'], {})
    expect([...labels.values()]).toEqual(['GitHub A7F2', 'GitLab C920', '로컬 A7F2', '비공개 프로젝트', 'larva-hq'])
  })

  it('이름표에 있으면 그 이름을 쓰고, 회사 프로젝트에는 이름표를 적용하지 않는다', () => {
    const labels = projectLabels([a, b, '비공개 프로젝트'], { [a]: 'my-harness', '비공개 프로젝트': '회사 이름' })
    expect([...labels.values()]).toEqual(['my-harness', 'GitLab C920', '비공개 프로젝트'])
  })

  it('같은 종류에서 앞자리가 겹치면 달라질 때까지 늘린다', () => {
    const twin = 'gh1_a7f2c8ffe302bf45d86c2ea4179eb321'
    expect([...projectLabels([a, twin], {}).values()]).toEqual(['GitHub A7F2C891', 'GitHub A7F2C8FF'])
  })

  it('프로젝트 목록은 ID와 이름을 따로 가진다', () => {
    const list = todayEvents([w(1, 'a', 'analyst', 'working', a)], base)
    expect(projectsOf(list)).toEqual([{ id: a, name: 'GitHub A7F2', desc: '' }])
  })
})

describe('실시간 화면 상태', () => {
  const list = todayEvents(
    [w(1, 'a', 'verifier', 'review', 'p1'), w(2, 'b', 'verifier', 'review', 'p2'), w(3, 'a', 'verifier', 'waiting', 'p1'), w(10, 'a', 'verifier', 'done', 'p1'), w(10.5, 'b', 'verifier', 'done', 'p2')],
    base,
  )
  const at_ = (now: number) => snapshot(list, projectsOf(list), now, DONE_LINGER).staff.verifier

  it('같은 역할의 세션을 따로 세고 가장 급한 상태를 보여준다', () => {
    expect(at_(3.1).sessions).toHaveLength(2)
    expect(at_(3.1).status).toBe('waiting')
  })

  it('기록이 도착한 그 초에 상태가 바뀐다', () => {
    expect(at_(2.99).status).toBe('review')
    expect(at_(3).status).toBe('waiting')
  })

  it('완료한 세션은 잠시 뒤 휴식으로 넘어간다', () => {
    expect(at_(11).status).toBe('done')
    expect(at_(12.1).sessions).toHaveLength(1)
    expect(at_(12.5).status).toBe('idle')
    expect(at_(12.5).since).toBe(12.5)
  })

  it('휴식 시작은 마지막 세션이 끝난 시각이다', () => {
    const two = todayEvents([w(1, 'a', 'verifier', 'review'), w(2, 'b', 'verifier', 'review'), w(10, 'a', 'verifier', 'done'), w(20, 'b', 'verifier', 'idle')], base)
    expect(snapshot(two, [], 30, DONE_LINGER).staff.verifier.since).toBe(20)
  })

  it('데모에서는 완료가 그대로 남는다', () => {
    expect(snapshot(list, [], 60).staff.verifier.status).toBe('done')
  })

  it('기록이 없으면 여섯 명 모두 쉰다', () => {
    const snap = snapshot([], [], 300, DONE_LINGER)
    expect(Object.values(snap.staff).every((s) => s.status === 'idle')).toBe(true)
    expect(snap.main.status).toBe('idle')
    expect(snap.staff.analyst.since).toBe(-540)
  })
})
