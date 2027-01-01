import { attentionRoles, formatClock, NO_FILTER, snapshot } from '../domain/derive'
import type { SessionEvent, Snapshot } from '../domain/types'
import { dayBase, DONE_LINGER } from './live'
import { journalRows, ownerLog } from './ownerLog'
import type { WireEvent } from './source'

export function editionDay(ms: number) {
  return new Date(dayBase(ms)).toISOString().slice(0, 10)
}

export function stamp(t: number) {
  const seconds = Math.floor((t + 540) * 60 + 1e-7)
  return formatClock(seconds / 60, 0) + ':' + String(seconds % 60).padStart(2, '0')
}

export function awaySummary(snap: Snapshot, base: number, from: number, until: number) {
  if (!Number.isFinite(from) || from >= until || dayBase(from) !== base || dayBase(until) !== base) return null
  const done = new Set<string>()
  for (const row of snap.past) {
    if (!row.role || row.status !== 'done') continue
    const at = base + row.t * 60_000
    if (at > from && at <= until) done.add(row.role + ':' + row.session)
  }
  const urgent = attentionRoles(snap).filter(id => {
    const staff = snap.staff[id]
    const at = base + staff.since * 60_000
    return staff.status !== 'unknown' && at > from && at <= until
  })
  return done.size || urgent.length ? { count: done.size, urgent } : null
}

/** 재생을 열 때의 원본과 종료 시각을 고정한다. 신호 중복은 장면 목록에서만 접는다. */
export function makeReel(base: number, end: number, staff: SessionEvent[], signals: WireEvent[]) {
  const events = staff.filter(e => e.t >= -540 && e.t <= end && e.t < 900)
  const owner = signals.filter(e => dayBase(e.at) === base && e.at <= base + end * 60_000)
  const { past } = snapshot(events, [], end, DONE_LINGER)
  const marks = journalRows(past, ownerLog(owner), NO_FILTER).sort((a, b) => a.t - b.t)
  const start = marks[0]?.t ?? end
  // 각 장면 사이를 최장 3초로 압축한다. 짧은 상태도 눈으로 볼 수 있게 1초는 둔다.
  const cuts = [{ t: start, seconds: 0 }]
  for (const t of [...marks.map(m => m.t), end]) {
    const prev = cuts[cuts.length - 1]
    if (t > prev.t) cuts.push({ t, seconds: prev.seconds + Math.min(3, Math.max(1, (t - prev.t) * 60)) })
  }
  return { base, start, end, events, owner, marks, cuts }
}

export type Reel = ReturnType<typeof makeReel>

function interpolate({ cuts }: Reel, value: number, source: 'seconds' | 't') {
  const target = source === 'seconds' ? 't' : 'seconds'
  if (value <= cuts[0][source]) return cuts[0][target]
  const i = cuts.findIndex(c => c[source] > value)
  if (i < 0) return cuts[cuts.length - 1][target]
  const left = cuts[i - 1]
  const right = cuts[i]
  return left[target] + (right[target] - left[target]) * ((value - left[source]) / (right[source] - left[source]))
}

export function reelTime(reel: Reel, seconds: number, compact: boolean) {
  return compact ? interpolate(reel, seconds, 'seconds') : Math.max(reel.start, Math.min(reel.end, reel.start + seconds / 60))
}

export function timeOnReel(reel: Reel, t: number, compact: boolean) {
  return compact ? interpolate(reel, t, 't') : Math.max(0, Math.min(t, reel.end) - reel.start) * 60
}
