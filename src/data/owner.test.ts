import { expect, it } from 'vitest'
import { ownerAt, recentSignals } from './owner'
import { dayBase, projectsOf, todayEvents } from './live'
import type { WireEvent } from './source'

const time = Date.UTC(2026, 11, 31, 3)
const at = (s: number) => time + s * 1000
const signal = (s: number, status: string, session = 'a'): WireEvent => ({ session, status, role: 'owner', project: null, at: at(s) })

it('출근, 지시, 업무, 휴식, 퇴근 후 빈 의자 순으로 바뀐다', () => {
  const turns = [signal(0, 'working'), signal(20, 'done')]
  const samples = [0, 4, 9, 21, 141, 145].map((s) => ownerAt(turns, at(s)))
  expect(samples).toEqual(['arrive', 'direct', 'work', 'coffee', 'leave', 'away'])
  expect(ownerAt([...turns, signal(31, 'working', 'b')], at(32))).toBe('direct')
})

it('짧은 Guide도 보이고 역순으로 도착한 종료와 중복 신호를 처리한다', () => {
  const turns = [signal(0, 'done'), signal(1, 'guide'), signal(3, 'guide')]
  expect(ownerAt(turns, at(2))).toBe('guide')
  expect(ownerAt(turns, at(5))).toBe('coffee')
  expect(ownerAt(turns, at(150))).toBe('away')
})

it('다른 탭에서 종료해도 진행 중인 대화로 돌아온다', () => {
  const turns = [signal(0, 'working'), signal(10, 'guide', 'b'), signal(20, 'done', 'b')]
  expect(ownerAt(turns, at(12))).toBe('guide')
  expect(ownerAt(turns, at(21))).toBe('work')
  expect(ownerAt(turns, at(605))).toBe('away')
})

it('당일 신호만 사용하고 사장님을 직원, 프로젝트, 일지에 넣지 않는다', () => {
  const turns = [signal(0, 'working'), signal(35, 'done')]
  expect(ownerAt(turns, Date.UTC(2026, 11, 31, 15))).toBe('away')
  expect(ownerAt([{ ...signal(0, 'working'), project: 'x' }, signal(0, 'error')], at(4))).toBe('away')
  const staff = todayEvents(turns, dayBase(time))
  expect(staff).toEqual([])
  expect(projectsOf(staff)).toEqual([])
  expect(ownerAt([signal(0, 'done')], at(1))).toBe('away')
})

it('탭을 계속 열어도 15분을 넘긴 사장님 신호와 자정을 넘긴 신호는 버린다', () => {
  const fresh = [signal(1, 'working')]
  expect(recentSignals(fresh, at(900))).toBe(fresh)
  expect(recentSignals([signal(0, 'working'), ...fresh], at(901))).toEqual(fresh)
  const midnight = Date.UTC(2026, 11, 31, 15)
  expect(recentSignals([{ ...fresh[0], at: midnight - 1 }], midnight)).toEqual([])
})
