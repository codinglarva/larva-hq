import { useMemo } from 'react'
import { ActivityList, StaffStatus } from './Activity'
import { STAFF, type RoleId } from '../assets/staff'
import { journalRows, ownerLog } from '../data/ownerLog'
import type { Link, WireEvent } from '../data/source'
import { NO_FILTER, headerStats } from '../domain/derive'
import type { Snapshot } from '../domain/types'
import { Icon } from './Icon'
import { Sprite } from './Sprite'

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
  const rows = useMemo(() => journalRows(snap.past, owner, NO_FILTER).slice(0, 6), [snap.past, owner])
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
        <ActivityList rows={rows} />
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
                  <StaffStatus status={status} />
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
