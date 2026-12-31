import { useMemo } from 'react'
import { STATUS_META } from '../assets/palette'
import { STAFF, type RoleId } from '../assets/staff'
import { journalRows, ownerLog } from '../data/ownerLog'
import type { Link, WireEvent } from '../data/source'
import { NO_FILTER, formatClock, headerStats } from '../domain/derive'
import type { Snapshot, Status } from '../domain/types'
import { Icon } from './Icon'
import { Sprite } from './Sprite'

const ACTIONS: Record<Status, string> = {
  working: '작업 시작', review: '검토 시작', idle: '세션 종료', done: '작업 완료',
  waiting: '입력 대기', error: '오류 발생', unknown: '상태 미확인',
}

const EMPTY = {
  connecting: '오늘 기록을 불러오는 중입니다.',
  lost: '연결이 끊겨 기록을 받을 수 없습니다.',
  open: '아직 오늘 기록이 없습니다.',
}

interface Props {
  snap: Snapshot
  link?: Link
  ownerSignals?: WireEvent[]
  highlight: RoleId | null
  onHighlight: (id: RoleId | null) => void
  onSelect: (id: RoleId) => void
  onHistory: () => void
}

/** 근무일지와 같은 순서로 표시하되, 사옥에는 프로젝트와 상세 작업을 노출하지 않는다. */
function RecentActivity({ snap, ownerSignals, link, onHistory }: Pick<Props, 'snap' | 'ownerSignals' | 'link' | 'onHistory'>) {
  const owner = useMemo(() => ownerLog(ownerSignals ?? []), [ownerSignals])
  const rows = useMemo(() => {
    const journal = journalRows(snap.past, owner, NO_FILTER)
    return journal.slice(0, 6).map((row, i) => {
      if (row.role === 'owner') return { ...row, action: row.task }
      let action = ACTIONS[row.status]
      if (row.status === 'working' || row.status === 'review') {
        // 권한 대기가 끝나면 같은 세션의 작업 신호가 다시 온다.
        const previous = journal.find((e, j) => j > i && e.role === row.role && e.session === row.session)
        if (previous?.status === 'waiting') action = row.status === 'working' ? '작업 재개' : '검토 재개'
      }
      return { ...row, action }
    })
  }, [snap.past, owner])
  return (
    <section aria-label="최근 활동">
      <div className="panel-heading">
        <h2><Icon name="activity" />최근 활동</h2>
        <button type="button" className="flex h-8 items-center gap-1 text-[13px] text-sub hover:text-leaf" onClick={onHistory}>
          전체 보기 <Icon name="arrow" size={14} />
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="my-auto py-5 text-center text-sm text-sub">{EMPTY[link ?? 'open']}</p>
      ) : (
        <ol className="activity-list">
          {rows.map((row, i) => {
            const name = row.role === 'owner' ? '사장님' : STAFF.find((s) => s.id === row.role)?.title ?? '메인 세션'
            const color = row.role === 'owner' ? '#ffce7f' : row.status === 'done' ? '#a5b9b0' : STATUS_META[row.status].color
            return (
              <li key={i} style={{ color }}>
                <i aria-hidden="true" />
                <time>{formatClock(row.t)}</time>
                <span>{name}</span>
                {row.action}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export function SidePanel(props: Props) {
  const { snap, onSelect, highlight, onHighlight } = props
  const { working } = headerStats(snap)
  return (
    <aside className="hq-panel" aria-label="직원 현황과 최근 활동">
      <section aria-label="직원 현황">
        <div className="panel-heading">
          <h2><Icon name="staff" />직원 현황</h2>
          <span className="staff-count">
            <span aria-hidden="true">{STAFF.map((s, i) => <i key={s.id} className={i < working ? 'bg-leaf' : 'bg-line2'} />)}</span>
            근무 중 <strong>{working}</strong> / {STAFF.length}
          </span>
        </div>
        <ul className="staff-list">
          {STAFF.map((s) => {
            const { status, sessions } = snap.staff[s.id]
            const meta = STATUS_META[status]
            const label = ['working', 'review', 'idle'].includes(status) ? meta.label + ' 중' : meta.label
            return (
              <li key={s.id}>
                <button
                  type="button"
                  data-staff={s.id}
                  data-highlight={highlight === s.id}
                  onMouseEnter={() => onHighlight(s.id)}
                  onMouseLeave={() => onHighlight(null)}
                  onFocus={() => onHighlight(s.id)}
                  onBlur={() => onHighlight(null)}
                  onClick={() => onSelect(s.id)}
                  aria-haspopup="dialog"
                >
                  <Sprite id={s.id} scale={1} />
                  <span className="min-w-0">{s.title}{sessions.length > 1 && <small className="ml-1 text-sub">×{sessions.length}</small>}</span>
                  <span className="staff-status" data-status={status} style={{ color: meta.color }}>
                    <i aria-hidden="true" />{label}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      <RecentActivity {...props} />
    </aside>
  )
}
