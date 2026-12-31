import type { OwnerAction } from '../office/paintOwner'
import { dayBase } from './live'
import type { WireEvent } from './source'

export type OwnerState = OwnerAction | 'away'

const ACTIVE_LIMIT = 10 * 60_000
const COFFEE = 2 * 60_000
const WALK = 3500
const GESTURE = 4000

/** 사옥 애니메이션은 최근 15분만 사용한다. 당일 일지는 별도로 유지한다. */
export function recentSignals(signals: WireEvent[], now: number): WireEvent[] {
  const cutoff = Math.max(dayBase(now) - 9 * 3_600_000, now - 15 * 60_000)
  if (signals.every((e) => e.at >= cutoff)) return signals
  return signals.filter((e) => e.at >= cutoff)
}

/** 한 요청마다 다른 익명 ID를 쓴다. 도착 순서와 관계없이 같은 턴의 첫 시작과 첫 종료만 반영한다. */
export function ownerTurns(wire: WireEvent[]) {
  const turns = new Map<string, { start?: number; stop?: number; guide?: boolean }>()
  for (const e of wire) {
    if (e.role !== 'owner' || e.project != null || !e.session || !Number.isFinite(e.at)) continue
    const turn = turns.get(e.session) ?? {}
    if (e.status === 'done') turn.stop = Math.min(turn.stop ?? Infinity, e.at)
    else if (e.status === 'working' || e.status === 'guide') {
      turn.start = Math.min(turn.start ?? Infinity, e.at)
      turn.guide ||= e.status === 'guide'
    } else continue
    turns.set(e.session, turn)
  }
  return turns
}

export function ownerAt(wire: WireEvent[], now: number): OwnerState {
  const midnight = dayBase(now) - 9 * 3_600_000
  const turns = ownerTurns(wire.filter((e) => e.at >= midnight && e.at <= now))

  // 여러 기기가 겹치면 진행 중인 가장 최근 요청을 보인다. 짧은 응답도 동작을 한 번은 보여 준다.
  let seatedUntil = -Infinity
  let active: OwnerState | undefined
  const ordered = [...turns.values()].sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
  for (const { start, stop, guide } of ordered) {
    if (start === undefined) continue
    const age = now - start
    const walk = !guide && start >= seatedUntil ? WALK : 0
    const gestureEnd = walk + GESTURE
    const ended = stop !== undefined && age >= gestureEnd
    if (!ended && age < ACTIVE_LIMIT) {
      if (guide) active = 'guide'
      else if (age < walk) active = 'arrive'
      else active = age < gestureEnd ? 'direct' : 'work'
    }
    // 중단 신호가 유실돼도 영구히 업무 중으로 남지 않는다.
    const end = stop === undefined ? start + ACTIVE_LIMIT : Math.max(start + gestureEnd, stop) + COFFEE
    seatedUntil = Math.max(seatedUntil, Math.min(end, start + ACTIVE_LIMIT))
  }
  if (active) return active
  if (now < seatedUntil) return 'coffee'
  return now < seatedUntil + WALK ? 'leave' : 'away'
}
