import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { WireEvent } from '../data/source'
import { snapshot } from '../domain/derive'
import type { Snapshot } from '../domain/types'
import { SidePanel } from './SidePanel'

function render(snap: Snapshot, ownerSignals: WireEvent[] = []) {
  return renderToStaticMarkup(createElement(SidePanel, {
    snap, ownerSignals, highlight: null, onHighlight() {}, onSelect() {}, onHistory() {},
  }))
}

it('사옥에는 직원 6명과 사장님을 포함한 최신 6건만 보이고 작업과 프로젝트 이름은 보이지 않는다', () => {
  const snap = snapshot(Array.from({ length: 6 }, (_, t) => ({
    t, session: 's', role: 'analyst', status: 'working', project: 'private-name', task: 'private-task',
  })), [], 10)
  const html = render(snap, [{ at: Date.parse('2026-12-30T09:08:00+09:00'), role: 'owner', session: 'o', status: 'guide' }])
  expect(html.match(/data-staff=/g)).toHaveLength(6)
  expect(html).toContain('<strong>1</strong>')
  expect(html.match(/<time>/g)).toHaveLength(6)
  expect(html).toMatch(/09:08.*사장님.*Guide 학습 시작.*09:05.*작업 시작.*09:01/)
  expect(html).not.toContain('09:00')
  expect(html).not.toContain('private-')
})

it('시각을 되감으면 이후 기록은 보이지 않고 대기 인원은 근무 중으로 세지 않는다', () => {
  const html = render(snapshot([{ t: 42, session: 's', role: 'reviewer', status: 'review' }], [], 41))
  expect(html).toContain('아직 오늘 기록이 없습니다.')
  expect(html).toContain('<strong>0</strong>')
  expect(html).not.toContain('검토 시작')
})

it('입력 대기 중이던 세션만 재개로 표시하고 다른 세션은 시작으로 표시한다', () => {
  const html = render(snapshot([
    { t: 1, role: 'verifier', session: 'a', status: 'waiting' },
    { t: 2, role: 'verifier', session: 'b', status: 'review' },
    { t: 3, role: 'verifier', session: 'a', status: 'review' },
  ], [], 3))
  expect(html).toMatch(/09:03.*검토 재개.*09:02.*검토 시작.*09:01.*입력 대기/)
})
