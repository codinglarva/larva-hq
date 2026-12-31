import { ROLE_IDS, type RoleId } from '../assets/staff'
import { workSummary } from '../domain/derive'
import type { SessionEvent } from '../domain/types'
import { ownerTurns } from './owner'
import type { WireEvent } from './source'

export type Member = 'owner' | RoleId
export interface DailyRow {
  day: string
  role: Member
  activity_count: number
  guide_count: number
}

export type LoadHistory = (before: string) => Promise<DailyRow[]>
export type Counts = Record<Member | 'guide', number>
const empty = (): Counts => ({ owner: 0, guide: 0, analyst: 0, architect: 0, designer: 0, implementer: 0, verifier: 0, reviewer: 0 })

/** 당일은 수신한 이벤트에서 계산한다. SQL의 마감 기준과 똑같이 재개·종료는 더하지 않는다. */
export function todayCounts(past: SessionEvent[], now: number, signals: WireEvent[]): Counts {
  const counts = empty()
  for (const turn of ownerTurns(signals).values()) {
    if (turn.start === undefined) continue
    counts.owner++
    if (turn.guide) counts.guide++
  }
  const staff = workSummary(past, now)
  for (const role of ROLE_IDS) counts[role] = staff[role].count
  return counts
}

/** 날짜별 한 행으로 접고 오늘 진행분을 한 번만 더한다. Guide는 사장님 요청 중 일부다. */
export function activityTable(rows: DailyRow[], today: string, current: Counts) {
  const history = new Map<string, Counts>()
  for (const row of rows) {
    if (row.day >= today) continue
    const counts = history.get(row.day) ?? empty()
    counts[row.role] = row.activity_count
    if (row.role === 'owner') counts.guide = row.guide_count
    history.set(row.day, counts)
  }
  const days = [today, ...Array.from(history.keys()).sort().reverse()]
  const totals = { ...current }
  for (const counts of history.values()) {
    for (const role of ROLE_IDS) totals[role] += counts[role]
    totals.owner += counts.owner
    totals.guide += counts.guide
  }
  return { days, totals, counts: [current, ...days.slice(1).map((day) => history.get(day)!)] }
}

const DAY = 86_400_000

/** 한국 날짜 문자열을 기준으로 7일씩 묶는다. 집계 전인 날은 실제 0건과 구분한다. */
export function activityWeek(table: ReturnType<typeof activityTable>, requested: number) {
  const today = Date.parse(table.days[0])
  const offsets = table.days.map((day) => (today - Date.parse(day)) / DAY)
  // 기록이 통째로 빠진 주는 건너뛰되 다른 주의 날짜를 끌어와 빈 칸을 채우지는 않는다.
  const weeks = [...new Set(offsets.map((n) => Math.floor(n / 7)))]
  const page = Math.min(requested, weeks.length - 1)
  const totals = empty()
  const days = Array.from({ length: 7 }, (_, i) => {
    const offset = weeks[page] * 7 + 6 - i
    const date = new Date(today - offset * DAY)
    const index = offsets.indexOf(offset)
    const counts = index === -1 ? null : table.counts[index]
    if (counts) {
      for (const id of ROLE_IDS) totals[id] += counts[id]
      totals.owner += counts.owner
      totals.guide += counts.guide
    }
    return { day: date.toISOString().slice(0, 10), weekday: '일월화수목금토'[date.getUTCDay()], counts }
  })
  return { days, totals, page, hasOlder: page + 1 < weeks.length }
}
