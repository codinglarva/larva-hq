import type { RoleId } from '../assets/staff'

export type Status = 'idle' | 'working' | 'review' | 'waiting' | 'done' | 'error' | 'unknown'
export type Place = 'desk' | 'lounge' | 'meeting' | 'review'
export const STAGES = ['기획', '설계', '구현', '검증', '리뷰', '완료'] as const
export type Stage = (typeof STAGES)[number]

/**
 * 데이터 계약. 수집기는 "어느 세션이 어떤 상태가 됐다"는 사실만 보낸다.
 * 직원으로 묶어 보여주는 규칙은 derive.ts에 있다.
 */
export interface SessionEvent {
  /** 그날 09:00부터 지난 분. 실시간 기록은 소수이고 09:00 이전이면 음수다. */
  t: number
  session: string
  /** 하네스 역할. 역할 호출 없이 메인 세션이 직접 한 일이면 null */
  role: RoleId | null
  /** idle은 그 세션이 끝났거나 쉬고 있음을 뜻한다 */
  status: Status
  /** 실시간 화면에서만 사용. 최근 신호, 연속된 상태의 시작, 확인 불가 구간의 누적 분. */
  signal?: { last: number; since: number; missed: number }
  project?: string
  task?: string
  /** 회의처럼 상태와 별개로 자리가 정해질 때만 쓴다 */
  place?: 'meeting'
  /** 프로젝트 단계가 바뀔 때만 쓴다 */
  stage?: Stage
}

export interface Project {
  id: string
  name: string
  desc: string
}

export interface SessionState {
  session: string
  status: Status
  since: number
  lastSignal?: number
  task: string | null
  project: string | null
  place: 'meeting' | null
}

/** 직원 한 명이 화면에 보여줄 대표 상태 */
export interface StaffState extends Omit<SessionState, 'session'> {
  /** 이 역할로 진행 중인 세션. 급한 순서 */
  sessions: SessionState[]
}

export interface MainState {
  status: Status
  since: number
  task: string | null
}

export interface ProjectState {
  stage: Stage | null
  task: string | null
  members: RoleId[]
}

export interface Snapshot {
  staff: Record<RoleId, StaffState>
  main: MainState
  projects: Record<string, ProjectState>
  /** 기준 시각까지 일어난 이벤트 (시간순) */
  past: SessionEvent[]
}

export interface HeaderStats {
  working: number
  idle: number
  attention: number
  activeProjects: number
}
