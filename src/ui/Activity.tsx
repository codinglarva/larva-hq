import { STATUS_META } from '../assets/palette'
import { STAFF } from '../assets/staff'
import type { journalRows } from '../data/ownerLog'
import { formatClock } from '../domain/derive'
import type { Status } from '../domain/types'

type Entry = ReturnType<typeof journalRows>[number]
const ACTIONS: Record<Status, string> = {
  working: '작업 시작', review: '검토 시작', idle: '세션 종료', done: '작업 완료',
  waiting: '입력 대기', error: '오류 발생', unknown: '상태 미확인',
}

export function activityLabel(row: Entry) {
  if (row.role === 'owner') return row.task
  if (row.resumed) return row.status === 'review' ? '검토 재개' : '작업 재개'
  return ACTIONS[row.status]
}

export function activityColor(row: Entry) {
  if (row.role === 'owner') return row.guide ? '#d6b2ff' : '#ffce7f'
  return row.status === 'done' ? '#a5b9b0' : STATUS_META[row.status].color
}

export function roleName(role: Entry['role']) {
  return role === 'owner' ? '사장님' : STAFF.find((s) => s.id === role)?.title ?? '메인 세션'
}

export function ActivityList({ rows }: { rows: Entry[] }) {
  return (
    <ol className="activity-list">
      {rows.map((row, i) => (
        <li key={i} style={{ color: activityColor(row) }}>
          <i aria-hidden="true" />
          <time>{formatClock(row.t)}</time>
          <span>{roleName(row.role)}</span>
          {activityLabel(row)}
        </li>
      ))}
    </ol>
  )
}

export function StaffStatus({ status }: { status: Status }) {
  const meta = STATUS_META[status]
  const label = ['working', 'review', 'idle'].includes(status) ? meta.label + ' 중' : meta.label
  return (
    <span className="staff-status" data-status={status} style={{ color: meta.color }}>
      <i aria-hidden="true" />{label}
    </span>
  )
}
