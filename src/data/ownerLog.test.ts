import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { NO_FILTER, formatClock, snapshot } from '../domain/derive'
import type { SessionEvent } from '../domain/types'
import type { Live } from '../ui/useLive'
import { LogView } from '../ui/LogView'
import { journalRows, ownerLog } from './ownerLog'
import type { WireEvent } from './source'

const signal = (minute: number, status: string, session = 'turn'): WireEvent => ({
  at: Date.UTC(2026, 11, 31, 0, minute), role: 'owner', project: null, status, session,
})

it('같은 요청의 시작과 종료는 도착 순서와 재전송에 관계없이 한 줄씩 남긴다', () => {
  const signals = [signal(30, 'done'), signal(31, 'done'), signal(12, 'guide'), signal(0, 'guide')]
  const rows = journalRows([], ownerLog(signals), NO_FILTER)
  expect(rows.map((e) => [formatClock(e.t), e.status, e.task])).toEqual([
    ['09:30', 'done', 'Guide 학습 종료'],
    ['09:00', 'working', 'Guide 학습 시작'],
  ])
  expect(journalRows([], ownerLog(signals.reverse()), NO_FILTER)).toEqual(rows)
})

it('한국 시각 자정의 종료도 표시하며 시작이나 종료 신호를 만들어 내지 않는다', () => {
  const rows = journalRows([], ownerLog([signal(-540, 'done'), signal(899, 'working', 'new')]), NO_FILTER)
  expect(rows.map((e) => [formatClock(e.t), e.task])).toEqual([['23:59', '업무 지시'], ['00:00', '업무 종료']])
})

it('직원과 섞어서 시간순으로 보되 사장님은 어떤 프로젝트에도 포함하지 않는다', () => {
  const staff: SessionEvent[] = [{ session: 'turn', role: 'verifier', status: 'review', t: 10, project: 'private' }]
  const owner = ownerLog([signal(0, 'working'), signal(15, 'done'), { ...signal(5, 'guide', 'wrong'), project: 'private' }])
  expect(journalRows(staff, owner, NO_FILTER).map((e) => e.t)).toEqual([15, 10, 0])
  expect(journalRows(staff, owner, { ...NO_FILTER, project: 'private' })).toEqual(staff)
  expect(journalRows(staff, owner, { ...NO_FILTER, who: 'verifier' })).toEqual(staff)
  expect(journalRows(staff, owner, { ...NO_FILTER, who: 'owner', status: 'done' })).toMatchObject([{ t: 15, task: '업무 종료' }])
  expect(journalRows(staff, owner, { ...NO_FILTER, who: 'owner', project: 'private' })).toEqual([])
  expect(journalRows(staff, owner, { ...NO_FILTER, who: 'main' })).toEqual([])
})

it('실시간 근무일지에는 사장님 필터와 통계 전환이 있고 데모에는 기존 메인 세션만 있다', () => {
  const base = { snap: snapshot([], [], 60), now: 60, projects: [], onSelect() {}, onProject() {} }
  const context: Live = {
    source: { demo: false, projects: [], events: [], end: 60 },
    play: { now: 60, playing: true, speed: 1, jump: 0, toggle() {}, cycleSpeed() {}, seek() {} },
    base: Date.UTC(2026, 11, 31), link: 'open', owner: 'guide', ownerSignals: [signal(0, 'guide')],
  }
  const live = renderToStaticMarkup(createElement(LogView, { ...base, live: context }))
  expect(live).toContain('<option value="owner">사장님</option>')
  expect(live).toContain('Guide 학습 시작')
  expect(live).toContain('날짜별 통계')
  expect(live).not.toContain('구성원별 활동')
  expect(live).not.toContain('메인 세션')
  const demo = renderToStaticMarkup(createElement(LogView, base))
  expect(demo).toContain('메인 세션')
  expect(demo).not.toContain('사장님')
  expect(demo).not.toContain('날짜별 통계')
})

it('Guide 필터는 시작과 종료를 함께 보여 주고 프로젝트 선택 시에는 둘 다 숨긴다', () => {
  const owner = ownerLog([signal(2, 'done'), signal(0, 'guide'), signal(4, 'working', 'other')])
  const guide = { ...NO_FILTER, status: 'guide' } as const
  expect(journalRows([], owner, guide).map((e) => e.task)).toEqual(['Guide 학습 종료', 'Guide 학습 시작'])
  expect(journalRows([], owner, { ...guide, project: 'p' })).toEqual([])
})
