import { ROLE_IDS } from '../assets/staff'
import type { Snapshot, Status } from './types'

const ORDER = ['error', 'input', 'done', 'retry', 'review', 'keys'] as const
export type Cue = (typeof ORDER)[number]

export function cueAllowed(cue: Cue, focus: boolean): boolean {
  return !focus || cue === 'input' || cue === 'error'
}

function transition(from: Status, to: Status): Cue | undefined {
  if (from === to) return
  if (to === 'working' || to === 'review') {
    if (from === 'unknown') return
    if (from === 'error') return 'retry'
    if (from === 'waiting') return 'keys'
    return to === 'review' ? 'review' : 'keys'
  }
  if (to === 'waiting') return 'input'
  if (to === 'done' || to === 'error') return to
}

export interface SoundFrame {
  staff: Snapshot['staff']
  /** 실시간은 한국 날짜 기준 시각, 데모는 마지막 시각 이동 번호 */
  period: number
  active: boolean
}

/** 말풍선이 바뀔 때만 알린다. 여러 직원이 동시에 바뀌면 확인할 일이 먼저다. */
export function statusCue(before: SoundFrame | undefined, after: SoundFrame): Cue | undefined {
  if (!before?.active || !after.active || before.period !== after.period) return
  const cues = ROLE_IDS.map((role) => transition(before.staff[role].status, after.staff[role].status))
  return ORDER.find((cue) => cues.includes(cue))
}
