import type { LoadHistory } from './daily'
import type { Project, SessionEvent } from '../domain/types'
import { DEMO_END, DEMO_EVENTS } from './demoEvents'
import { DEMO_PROJECTS } from './demoProjects'

/**
 * 화면이 아는 유일한 데이터 경계.
 * 데모는 고정된 목록을, 실시간은 LiveFeed에서 받은 기록을 같은 모양으로 넘긴다.
 */
export interface OfficeSource {
  /** true면 화면에 데모 데이터임을 표시한다 */
  readonly demo: boolean
  readonly projects: Project[]
  readonly events: SessionEvent[]
  /** 재생할 수 있는 마지막 시각(분) */
  readonly end: number
}

export const demoSource: OfficeSource = {
  demo: true,
  projects: DEMO_PROJECTS,
  events: DEMO_EVENTS,
  end: DEMO_END,
}

export type Link = 'connecting' | 'open' | 'lost'

/** 수집 서버가 보내는 기록 한 건. 작업 내용과 경로는 담지 않는다. */
export interface WireEvent {
  /** 일어난 시각(epoch ms) */
  at: number
  session: string
  role: string
  status: string
  project?: string | null
}

/** 실시간 기록을 받아 오는 통로. 다시 붙으면 놓친 기록도 events로 넘긴다. */
export interface LiveFeed {
  loadHistory?: LoadHistory
  subscribe(on: { events: (list: WireEvent[]) => void; link: (state: Link) => void }): () => void
}
