import { ROLE_IDS, type RoleId } from '../assets/staff'
import { STATUS_META } from '../assets/palette'
import type { Project, SessionEvent, Stage, Status } from '../domain/types'
import type { WireEvent } from './source'

/** 완료한 직원이 책상에 남아 있는 시간(분) */
export const DONE_LINGER = 2

const STATUSES: Status[] = ['idle', 'working', 'review', 'waiting', 'done', 'error']

/** 역할이 일하면 프로젝트가 그 단계에 있다고 본다. "완료"는 역할만으로 알 수 없다. */
const STAGE_OF: Record<RoleId, Stage> = {
  analyst: '기획',
  architect: '설계',
  designer: '설계',
  implementer: '구현',
  verifier: '검증',
  reviewer: '리뷰',
}

const DAY = 86400000
const KST = 9 * 3600000

/**
 * 한국 시각으로 그날 09:00의 epoch ms. SessionEvent.t의 기준이다.
 * 서버의 "오늘"이 한국 시각이므로 기기 시간대와 무관하게 한국 날짜를 쓴다.
 */
export function dayBase(ms: number): number {
  return Math.floor((ms + KST) / DAY) * DAY
}

/**
 * 받은 기록을 화면 이벤트로 바꾼다. 여섯 역할이 아니거나 모르는 상태면 버린다.
 * 작업 내용은 오지 않으므로 상태 문구로 채운다.
 */
export function fromWire(w: WireEvent, base: number): SessionEvent | null {
  const role = ROLE_IDS.find((id) => id === w.role)
  const status = STATUSES.find((s) => s === w.status)
  if (!role || !status || !Number.isFinite(w.at) || !w.session) return null
  const active = status === 'working' || status === 'review'
  return {
    t: (w.at - base) / 60000,
    session: w.session,
    role,
    status,
    project: w.project || undefined,
    task: status === 'idle' ? undefined : STATUS_META[status].label,
    stage: active && w.project ? STAGE_OF[role] : undefined,
  }
}

/** 오늘(기준일 00:00부터 24시간) 기록만 시간순으로 */
export function todayEvents(wire: WireEvent[], base: number): SessionEvent[] {
  return wire
    .map((w) => fromWire(w, base))
    .filter((e): e is SessionEvent => e !== null && e.t >= -540 && e.t < 900)
    .sort((a, b) => a.t - b.t)
}

/** 기록에 나온 프로젝트 별칭으로 프로젝트 목록을 만든다 */
export function projectsOf(events: SessionEvent[]): Project[] {
  const ids = [...new Set(events.map((e) => e.project).filter((p): p is string => !!p))]
  return ids.map((id) => ({ id, name: id, desc: '' }))
}
