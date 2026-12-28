import type { Project, SessionEvent } from '../domain/types'
import { DEMO_END, DEMO_EVENTS } from './demoEvents'
import { DEMO_PROJECTS } from './demoProjects'

/**
 * 화면이 아는 유일한 데이터 경계.
 * 지금은 데모 데이터가 구현하고, 추후 수집기(FastAPI) 어댑터로 바꾼다.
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
