import { filterLog, type LogFilter } from '../domain/derive'
import type { SessionEvent } from '../domain/types'
import { dayBase } from './live'
import { ownerTurns } from './owner'
import type { WireEvent } from './source'

export type JournalFilter = Omit<LogFilter, 'who' | 'status'> & {
  who: LogFilter['who'] | 'owner'
  status: LogFilter['status'] | 'guide'
}
type OwnerEntry = Pick<SessionEvent, 't' | 'session'> & {
  role: 'owner'
  status: 'working' | 'done'
  task: string
  guide: boolean
  project?: never
}

/** 오늘 받은 요청별 첫 시작과 첫 종료만 남긴다. 종료가 먼저 도착해도 같은 요청의 종류를 쓴다. */
export function ownerLog(signals: WireEvent[]): OwnerEntry[] {
  const rows: OwnerEntry[] = []
  for (const [session, { start, stop, guide }] of ownerTurns(signals)) {
    if (stop !== undefined) {
      rows.push({ t: (stop - dayBase(stop)) / 60_000, session, role: 'owner', guide: !!guide, status: 'done', task: guide ? 'Guide 학습 종료' : '업무 종료' })
    }
    if (start !== undefined) {
      rows.push({ t: (start - dayBase(start)) / 60_000, session, role: 'owner', guide: !!guide, status: 'working', task: guide ? 'Guide 학습 시작' : '업무 지시' })
    }
  }
  return rows
}

/** 사장님은 직원의 프로젝트를 이어받지 않고 근무일지에서만 합친다. */
export function journalRows(past: SessionEvent[], owner: OwnerEntry[], filter: JournalFilter) {
  const { who, status, project } = filter
  const staff = who === 'owner' || status === 'guide' ? [] : filterLog(past, { who, status, project })
  if (!owner.length || project !== 'all' || (who !== 'owner' && who !== 'all')) return staff
  const matching = owner.filter((row) => status === 'all' || row.status === status || (status === 'guide' && row.guide))
  return [...staff, ...matching].sort((a, b) => b.t - a.t)
}
