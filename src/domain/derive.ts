import { ROLE_IDS, type RoleId } from '../assets/staff'
import { collapseSignals, timeoutFor } from './liveSignals'
import type {
  HeaderStats,
  Place,
  Project,
  ProjectState,
  SessionEvent,
  SessionState,
  Snapshot,
  StaffState,
  Status,
} from './types'

/** 한 직원에게 세션이 여러 개일 때 대표로 보여줄 순서 */
const PRIORITY: Record<Status, number> = { error: 6, waiting: 5, review: 4, working: 3, unknown: 2, done: 1, idle: 0 }

/** 사용자가 확인해야 하는 상태 */
export const ATTENTION: Status[] = ['error', 'waiting', 'unknown']

const idleStaff = (since: number): StaffState => ({
  status: 'idle',
  since,
  task: null,
  project: null,
  place: null,
  sessions: [],
})

/** 실시간 화면에서 기록이 없는 직원은 그날 00:00부터 쉰 것으로 본다 (09:00 기준 분) */
const DAY_START = -540

/** 세션 목록에서 직원이 보여줄 대표 상태를 고른다 */
function staffOf(list: SessionState[], idleSince: number): StaffState {
  if (list.length === 0) return idleStaff(idleSince)
  const sorted = [...list].sort((a, b) => PRIORITY[b.status] - PRIORITY[a.status] || b.since - a.since)
  const { session: _session, ...top } = sorted[0]
  return { ...top, sessions: sorted }
}

/**
 * 이벤트 목록에서 특정 시각의 화면 상태를 계산한다. events는 시간순이 아니어도 된다.
 * doneLinger(분)를 주면 완료한 세션을 그 시간 뒤에 휴식으로 넘긴다. 실시간 기록에는 세션 종료가 따로 오지 않는다.
 */
export function snapshot(events: SessionEvent[], projects: Project[], now: number, doneLinger?: number): Snapshot {
  const ordered = events.filter((e) => e.t <= now).sort((a, b) => a.t - b.t)
  const past = doneLinger === undefined ? ordered : collapseSignals(ordered)
  /** 역할별로 마지막 세션이 끝난 시각 */
  const ended: Partial<Record<RoleId, number>> = {}
  const live = Object.fromEntries(ROLE_IDS.map((id) => [id, new Map<string, SessionState>()])) as Record<
    RoleId,
    Map<string, SessionState>
  >
  const staff = {} as Record<RoleId, StaffState>
  const members: Record<string, Set<RoleId>> = {}
  const proj: Record<string, ProjectState> = {}
  for (const p of projects) {
    proj[p.id] = { stage: null, task: null, members: [] }
    members[p.id] = new Set()
  }
  let main: Snapshot['main'] = { status: 'idle', since: 0, task: null }

  for (const e of past) {
    if (e.project && proj[e.project]) {
      if (e.role) members[e.project].add(e.role)
      if (e.stage) proj[e.project].stage = e.stage
      if (e.task) proj[e.project].task = e.task
    }
    if (e.role === null) {
      main = { status: e.status, since: e.t, task: e.task ?? null }
      continue
    }
    const sessions = live[e.role]
    if (e.status === 'idle') {
      sessions.delete(e.session)
      ended[e.role] = e.t
    }
    else {
      const expired = e.signal && now >= e.signal.last + timeoutFor(e.status)
      sessions.set(e.session, {
        session: e.session,
        status: expired ? 'unknown' : e.status,
        since: e.signal?.since ?? e.t,
        lastSignal: e.signal?.last,
        task: expired ? '최근 신호가 없어 확인할 수 없어요.' : e.task ?? null,
        project: e.project ?? null,
        place: e.place ?? null,
      })
    }
  }
  // 긴 다시보기에서도 같은 직원의 세션을 매 신호마다 정렬하지 않는다.
  for (const id of ROLE_IDS) {
    const active: SessionState[] = []
    let idleSince = ended[id] ?? (doneLinger === undefined ? 0 : DAY_START)
    for (const session of live[id].values()) {
      if (doneLinger !== undefined && session.status === 'done' && session.since + doneLinger <= now) {
        idleSince = Math.max(idleSince, session.since + doneLinger)
      } else active.push(session)
    }
    staff[id] = staffOf(active, idleSince)
  }
  for (const id in proj) proj[id].members = ROLE_IDS.filter((r) => members[id].has(r))
  return { staff, main, projects: proj, past }
}

/** 상태에 따라 직원이 있어야 할 자리 */
export function placeOf(st: Pick<StaffState, 'status' | 'place'>): Place {
  if (st.place === 'meeting') return 'meeting'
  if (st.status === 'idle') return 'lounge'
  if (st.status === 'review') return 'review'
  return 'desk'
}

/** 헤더 통계. 메인 세션은 직원 수에 넣지 않는다. */
export function headerStats(snap: Snapshot): HeaderStats {
  const count = (set: Status[]) => ROLE_IDS.filter((id) => set.includes(snap.staff[id].status)).length
  return {
    working: count(['working', 'review']),
    idle: count(['idle', 'done']),
    attention: count(ATTENTION),
    activeProjects: Object.values(snap.projects).filter((p) => p.stage && p.stage !== '완료').length,
  }
}

export interface WorkSummary {
  /** 작업·검토 신호가 있던 고유 세션 수 */
  count: number
  /** 작업·검토에 쓴 시간(분) */
  minutes: number
}

/** 직원별 오늘 누적. 세션마다 작업·검토 상태였던 구간을 더한다. past는 시간순이어야 한다. */
export function workSummary(past: SessionEvent[], now: number): Record<RoleId, WorkSummary> {
  const out = Object.fromEntries(ROLE_IDS.map((id) => [id, { count: 0, minutes: 0 }])) as Record<RoleId, WorkSummary>
  const counted = new Set<string>()
  const open = new Map<string, { role: RoleId; since: number; until: number; missed: number }>()
  const close = (session: string, t: number) => {
    const o = open.get(session)
    if (!o) return
    out[o.role].minutes += Math.max(0, Math.min(t, o.until) - o.since - o.missed)
    open.delete(session)
  }
  for (const e of past) {
    const key = `${e.role}:${e.session}`
    close(key, e.t)
    if (e.role && (e.status === 'working' || e.status === 'review')) {
      const until = e.signal ? e.signal.last + timeoutFor(e.status) : Infinity
      open.set(key, { role: e.role, since: e.t, until, missed: e.signal?.missed ?? 0 })
      if (!counted.has(key)) out[e.role].count++
      counted.add(key)
    }
  }
  for (const session of [...open.keys()]) close(session, now)
  return out
}

/** 사용자가 확인해야 하는 직원. 급한 순서 */
export function attentionRoles(snap: Snapshot): RoleId[] {
  return ROLE_IDS.filter((id) => ATTENTION.includes(snap.staff[id].status)).sort(
    (a, b) => PRIORITY[snap.staff[b].status] - PRIORITY[snap.staff[a].status],
  )
}

export interface LogFilter {
  /** 'main'은 역할 없이 메인 세션이 직접 한 일 */
  who: RoleId | 'main' | 'all'
  status: Status | 'all'
  project: string | 'all'
}

export const NO_FILTER: LogFilter = { who: 'all', status: 'all', project: 'all' }

/**
 * 근무일지에 보여줄 기록. 최근 것이 먼저다.
 * 세션 종료처럼 프로젝트가 빠진 기록은 그 세션의 직전 프로젝트를 이어받는다.
 */
export function filterLog(past: SessionEvent[], f: LogFilter): (SessionEvent & { resumed?: boolean })[] {
  const waiting = new Set<string>()
  const last = new Map<string, string>()
  return past
    .map((e) => {
      // 상태로 거르기 전에 같은 직원·세션의 직전 대기와 프로젝트를 확인한다.
      const key = `${e.role}:${e.session}`
      const resumed = waiting.has(key) && (e.status === 'working' || e.status === 'review')
      if (e.status === 'waiting') waiting.add(key)
      else waiting.delete(key)
      if (e.project) last.set(key, e.project)
      const project = e.project ?? (e.role ? last.get(key) : undefined)
      const row = project === e.project ? e : { ...e, project }
      return resumed ? { ...row, resumed } : row
    })
    .filter(
      (e) =>
        (f.who === 'all' || (f.who === 'main' ? e.role === null : e.role === f.who)) &&
        (f.status === 'all' || e.status === f.status) &&
        (f.project === 'all' || e.project === f.project),
    )
    .reverse()
}

/** 분을 "1시간 5분" 꼴로 */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes))
  if (m < 60) return `${m}분`
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`
}

/** 09:00 기준 분을 HH:MM으로 */
export function formatClock(t: number, baseMinutes = 540): string {
  const m = Math.floor(t) + baseMinutes
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** 프로젝트별 최근 기록과 참여 상태. 다른 프로젝트에서 맡은 세션은 섞지 않는다. */
export function projectCards(snap: Snapshot, projects: Project[]) {
  const recent = new Map<string, ReturnType<typeof filterLog>>()
  for (const row of filterLog(snap.past, NO_FILTER)) {
    if (!row.project) continue
    const list = recent.get(row.project) ?? []
    if (list.length < 4) list.push(row)
    recent.set(row.project, list)
  }
  return projects.map((p) => {
    const state = snap.projects[p.id]
    const members = state.members.map((role) => {
      // 세션은 이미 우선순위순으로 정렬되어 있다.
      const session = snap.staff[role].sessions.find((s) => s.project === p.id)
      return { role, status: session?.status ?? 'idle' }
    })
    const active = members.filter((m) => m.status !== 'idle' && m.status !== 'done')
    const status = active.sort((a, b) => PRIORITY[b.status] - PRIORITY[a.status])[0]?.status ?? 'idle'
    const rows = recent.get(p.id) ?? []
    return { ...p, members, rows, status, stage: state.stage, last: rows[0]?.t ?? -Infinity }
  }).sort((a, b) => b.last - a.last)
}
