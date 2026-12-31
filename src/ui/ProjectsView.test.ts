import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { filterLog, NO_FILTER, projectCards, snapshot } from '../domain/derive'
import { ProjectsView } from './ProjectsView'

const projects = ['left', 'right', '비공개 프로젝트'].map((id) => ({ id, name: id, desc: '' }))
const snap = snapshot([
  { session: 'a', t: 1, role: 'verifier', project: 'left', status: 'working' },
  { session: 'b', t: 2, role: 'verifier', project: 'right', status: 'waiting' },
  { session: 'a', t: 3, role: 'verifier', status: 'idle' },
  { session: 'c', t: 4, role: 'architect', project: 'right', status: 'working' },
], projects, 5)

it('프로젝트의 직원 상태와 최근 활동은 같은 직원의 다른 프로젝트와 분리된다', () => {
  const cards = projectCards(snap, projects)
  expect(cards.map((p) => [p.id, p.status])).toEqual([
    ['right', 'waiting'], ['left', 'idle'], ['비공개 프로젝트', 'idle'],
  ])
  expect(cards[1].members).toEqual([{ role: 'verifier', status: 'idle' }])
  expect(cards[1].rows.map((row) => row.t)).toEqual([3, 1])
  expect(cards[2].rows).toHaveLength(0)
})

it('일지에서 선택한 프로젝트의 상세와 기록만 연다', () => {
  const html = renderToStaticMarkup(createElement(ProjectsView, {
    snap, projects, initialProject: 'left', onSelect() {}, onHistory() {},
  }))
  const detail = html.slice(html.indexOf('<aside'))
  expect(detail).toContain('left')
  expect(detail).toContain('세션 종료')
  expect(detail).not.toContain('입력 대기')
  expect(detail).toContain('근무일지에서 보기')
})

it('같은 세션 이름이어도 다른 직원의 프로젝트를 상속하지 않고 상태로 걸러도 재개를 구별한다', () => {
  const past = snapshot([
    { session: 's', t: 1, role: 'analyst', project: 'left', status: 'waiting' },
    { session: 's', t: 2, role: 'designer', project: 'right', status: 'working' },
    { session: 's', t: 3, role: 'analyst', status: 'working' },
  ], projects, 4).past
  const list = filterLog(past, { ...NO_FILTER, status: 'working' })
  expect(list[0]).toMatchObject({ resumed: true, project: 'left' })
  expect(list[1].resumed).toBeUndefined()
})
