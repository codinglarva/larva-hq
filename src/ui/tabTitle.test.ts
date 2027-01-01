import { expect, it } from 'vitest'
import { snapshot } from '../domain/derive'
import type { SessionEvent } from '../domain/types'
import { tabTitle } from './tabTitle'

function staff(...events: [SessionEvent['role'], SessionEvent['status']][]) {
  return snapshot(events.map(([role, status], i) => ({
    role, status, session: `secret-${i}`, project: 'private', task: 'internal', t: 1,
  })), [], 1).staff
}

it('데모와 연결 상태는 마지막으로 수신한 업무보다 먼저 표시한다', () => {
  const prior = staff(['designer', 'error'])
  expect(tabTitle(prior)).toBe('데모 · Larva HQ')
  expect(tabTitle(prior, 'connecting')).toBe('연결 중 · Larva HQ')
  expect(tabTitle(prior, 'lost')).toBe('연결 끊김 · Larva HQ')
})

it('오류와 입력 대기가 겹치면 직원별 대표 상태로 집계하고 작업 정보를 숨긴다', () => {
  const team = staff(['designer', 'waiting'], ['designer', 'error'], ['analyst', 'waiting'],
    ['analyst', 'waiting'], ['implementer', 'waiting'], ['architect', 'unknown'])
  expect(tabTitle(team, 'open')).toBe('🔴 오류 1명 · 🟡 입력 대기 2명 · Larva HQ')
  expect(tabTitle(staff(['analyst', 'waiting']), 'open')).toBe('🟡 입력 대기 1명 · Larva HQ')
})

it('다른 직원이 근무 중이어도 미확인을 우선한다', () => {
  expect(tabTitle(staff(['analyst', 'unknown'], ['verifier', 'review']), 'open')).toBe('상태 미확인 1명 · Larva HQ')
})

it('작업·검토 직원만 한 번씩 세고 일이 끝나면 기본 제목으로 돌아간다', () => {
  const team = staff(['analyst', 'working'], ['analyst', 'working'], ['verifier', 'review'], [null, 'working'])
  expect(tabTitle(team, 'open')).toBe('근무 중 2명 · Larva HQ')
  expect(tabTitle(staff(['analyst', 'done'], ['verifier', 'idle']), 'open')).toBe('Larva HQ')
})
