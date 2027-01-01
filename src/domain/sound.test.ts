import { expect, it } from 'vitest'
import { snapshot } from './derive'
import { cueAllowed, statusCue, type SoundFrame } from './sound'
import type { Status } from './types'

function frame(status: Status, options: Partial<SoundFrame> = {}): SoundFrame {
  const { staff } = snapshot([{ role: 'designer', session: 'a', status, t: 1 }], [], 2)
  return { staff, active: true, period: 0, ...options }
}

it.each([
  ['idle', 'working', 'keys'], ['working', 'review', 'review'], ['working', 'waiting', 'input'],
  ['waiting', 'working', 'keys'], ['waiting', 'review', 'keys'], ['review', 'done', 'done'],
  ['working', 'error', 'error'], ['error', 'working', 'retry'], ['error', 'review', 'retry'],
  ['working', 'working', undefined], ['working', 'unknown', undefined], ['done', 'idle', undefined],
] as const)('%s → %s 신호에 맞는 소리를 고른다', (from, to, sound) => {
  expect(statusCue(frame(from), frame(to))).toBe(sound)
})

it('초기 기록, 재연결, 자정과 데모 시각 이동에는 소리를 내지 않는다', () => {
  expect(statusCue(undefined, frame('waiting'))).toBeUndefined()
  expect(statusCue(frame('idle', { active: false }), frame('working'))).toBeUndefined()
  expect(statusCue(frame('working'), frame('done', { active: false }))).toBeUndefined()
  expect(statusCue(frame('working'), frame('done', { period: 1 }))).toBeUndefined()
})

it('동시에 바뀐 직원 중 오류를 먼저 알린다', () => {
  const after = frame('waiting')
  after.staff.implementer.status = 'error'
  after.staff.verifier.status = 'done'
  expect(statusCue(frame('working'), after)).toBe('error')
})

it('집중 모드에서는 입력 요청과 오류만 울리며 해제하면 모든 알림이 돌아온다', () => {
  const cues = ['keys', 'review', 'input', 'done', 'error', 'retry'] as const
  expect(cues.filter((cue) => cueAllowed(cue, true))).toEqual(['input', 'error'])
  expect(cues.filter((cue) => cueAllowed(cue, false))).toEqual(cues)
})

it('다시보기 동안 받은 알림을 사옥 복귀 시 재생하지 않는다', () => {
  const replay = frame('working', { active: false })
  expect(statusCue(frame('waiting'), replay)).toBeUndefined()
  expect(statusCue(replay, frame('error'))).toBeUndefined()
  expect(statusCue(frame('error'), frame('waiting'))).toBe('input')
})
