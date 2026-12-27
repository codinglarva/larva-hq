import { ROLE_IDS, type RoleId } from '../assets/staff'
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
const PRIORITY: Record<Status, number> = { error: 6, waiting: 5, unknown: 4, review: 3, working: 2, done: 1, idle: 0 }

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

/** 이벤트 목록에서 특정 시각의 화면 상태를 계산한다. events는 시간순이 아니어도 된다. */
export function snapshot(events: SessionEvent[], projects: Project[], now: number): Snapshot {
  const past = events.filter((e) => e.t <= now).sort((a, b) => a.t - b.t)
  const live = Object.fromEntries(ROLE_IDS.map((id) => [id, new Map<string, SessionState>()])) as Record<
    RoleId,
    Map<string, SessionState>
  >
  const staff = Object.fromEntries(ROLE_IDS.map((id) => [id, idleStaff(0)])) as Record<RoleId, StaffState>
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
    if (e.status === 'idle') sessions.delete(e.session)
    else
      sessions.set(e.session, {
        session: e.session,
        status: e.status,
        since: e.t,
        task: e.task ?? null,
        project: e.project ?? null,
        place: e.place ?? null,
      })
    const list = [...sessions.values()].sort((a, b) => PRIORITY[b.status] - PRIORITY[a.status] || b.since - a.since)
    if (list.length === 0) staff[e.role] = idleStaff(e.t)
    else {
      const { session: _session, ...top } = list[0]
      staff[e.role] = { ...top, sessions: list }
    }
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

/** 09:00 기준 분을 HH:MM으로 */
export function formatClock(t: number, baseMinutes = 540): string {
  const m = Math.floor(t) + baseMinutes
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
