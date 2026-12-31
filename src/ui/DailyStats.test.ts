import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { DailyStats } from './DailyStats'
import type { Live } from './useLive'

it('이전 집계를 기다리는 동안 오늘의 수신 내역만 표시한다', () => {
  const base = Date.parse('2027-01-01T00:00:00Z')
  const live: Live = {
    base, link: 'lost', owner: 'guide',
    source: { demo: false, events: [], projects: [], end: 10 },
    play: { now: 10, speed: 1, playing: true, jump: 0, toggle() {}, cycleSpeed() {}, seek() {} },
    ownerSignals: [{ at: base, role: 'owner', status: 'guide', session: 's' }],
  }
  const html = renderToStaticMarkup(createElement(DailyStats, {
    live, past: [{ t: 1, session: 'a', role: 'designer', status: 'working' }], children: '근무일지',
    loadHistory: async () => [],
  }))
  expect(html).toContain('지난 기록을 불러오는 중')
  expect(html).toContain('연결 확인 중')
  expect(html).toContain('2026–2027년')
  expect(html.match(/data-heat=/g)).toHaveLength(7)
  expect(html).toContain('1월 1일 금요일')
  expect(html).toContain('Guide 학습 1건 포함')
  expect(html).toContain('UX 디자인 주임 1세션')
})
