import type { SessionEvent, Status } from './types'

/** 분 단위. 입력 대기는 도구를 실행할 수 없어서 더 오래 유지한다. */
export const ACTIVE_TIMEOUT = 15
const WAIT_TIMEOUT = 60

export function timeoutFor(status: Status) {
  if (status === 'waiting') return WAIT_TIMEOUT
  return status === 'working' || status === 'review' ? ACTIVE_TIMEOUT : Infinity
}

/**
 * 시간순으로 들어온 실시간 기록에서 연속된 같은 상태를 한 줄로 묶는다.
 * t는 원래 시작, signal.last는 마지막 확인 시각이다. 중간에 확인이 끊긴 시간은
 * 다음 신호가 도착한 뒤에도 근무 시간으로 소급하지 않는다.
 */
export function collapseSignals(events: SessionEvent[]): SessionEvent[] {
  const last = new Map<string, SessionEvent>()
  const rows: SessionEvent[] = []
  for (const event of events) {
    const key = event.role + ':' + event.session
    const prev = last.get(key)
    // 완료한 호출의 느린 요청이 나중에 도착해도 다시 출근시키지 않는다.
    if (prev?.status === 'done' || prev?.status === 'idle') continue
    const limit = timeoutFor(event.status)
    if (prev && prev.status === event.status && prev.project === event.project && prev.signal) {
      const gap = event.t - prev.signal.last
      if (gap >= limit) {
        prev.signal.missed += gap - limit
        prev.signal.since = event.t
      }
      prev.signal.last = event.t
      continue
    }
    const row: SessionEvent = Number.isFinite(limit)
      ? { ...event, signal: { last: event.t, since: event.t, missed: 0 } }
      : event
    last.set(key, row)
    rows.push(row)
  }
  return rows
}
