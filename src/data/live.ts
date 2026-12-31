import { ROLE_IDS, type RoleId } from '../assets/staff'
import { STATUS_META } from '../assets/palette'
import type { Project, SessionEvent, Stage, Status } from '../domain/types'
import { PROJECT_NAMES } from './projectNames'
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

/** 훅이 만든 익명 프로젝트 ID. 앞 두 글자는 종류, 숫자는 ID 규칙의 버전이다. */
const ANON = /^(gh|gl|lo)\d+_([0-9a-f]{32})$/
const KIND = { gh: 'GitHub', gl: 'GitLab', lo: '로컬' }

/**
 * 프로젝트 ID마다 보일 이름. 이름표에 있으면 그 이름, 익명 ID면 "GitHub A7F2"처럼 종류와 앞 네 자리.
 * 같은 종류에서 앞자리가 겹치면 서로 달라질 때까지 자릿수를 늘린다. 그 밖의 값(예전 별칭, "비공개 프로젝트")은 그대로 쓴다.
 */
export function projectLabels(ids: string[], names: Record<string, string> = PROJECT_NAMES): Map<string, string> {
  const anon = ids.flatMap((id) => {
    const found = ANON.exec(id)
    return found && !names[id] ? [{ id, kind: KIND[found[1] as keyof typeof KIND], hex: found[2].toUpperCase() }] : []
  })
  const short = (one: (typeof anon)[number], size: number) => `${one.kind} ${one.hex.slice(0, size)}`
  const labels = new Map(ids.map((id) => [id, ANON.test(id) ? (names[id] ?? id) : id]))
  for (const one of anon) {
    let size = 4
    while (size < 32 && anon.some((other) => other.id !== one.id && short(other, size) === short(one, size))) size += 2
    labels.set(one.id, short(one, size))
  }
  return labels
}

/** 기록에 나온 프로젝트 값으로 프로젝트 목록을 만든다 */
export function projectsOf(events: SessionEvent[]): Project[] {
  const ids = [...new Set(events.map((e) => e.project).filter((p): p is string => !!p))]
  const labels = projectLabels(ids)
  return ids.map((id) => ({ id, name: labels.get(id) ?? id, desc: '' }))
}
