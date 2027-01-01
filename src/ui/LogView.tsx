import { useMemo, useRef, useState, type ReactNode } from 'react'
import ownerDesk from '../assets/owner-desk.png'
import { STATUS_META } from '../assets/palette'
import { STAFF, type RoleId } from '../assets/staff'
import type { LoadHistory } from '../data/daily'
import { journalRows, ownerLog, type JournalFilter } from '../data/ownerLog'
import { NO_FILTER, formatClock, formatDuration, workSummary } from '../domain/derive'
import type { Project, Snapshot, Status } from '../domain/types'
import { activityColor, activityLabel, roleName } from './Activity'
import { DailyStats } from './DailyStats'
import { Icon, type IconName } from './Icon'
import { Sprite } from './Sprite'
import type { Live } from './useLive'
import './journal.css'

const STATUSES = Object.keys(STATUS_META) as Status[]
const VIEWS = ['오늘 기록', '날짜별 통계'] as const
const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' })

interface Props {
  snap: Snapshot
  now: number
  projects: Project[]
  live?: Live
  loadHistory?: LoadHistory
  initialWho?: RoleId
  initialProject?: string
  guide?: boolean
  onReplay?: () => void
  onSelect: (id: RoleId) => void
  onProject: (id: string) => void
}

interface SelectProps<T extends string> {
  label: string
  icon: IconName
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}

function LogSelect<T extends string>({ label, icon, value, options, onChange }: SelectProps<T>) {
  const selected = options.find(([id]) => id === value)
  return (
    <label className="log-select" data-filtered={!!selected}>
      <Icon name={icon} size={16} />
      <span>{selected?.[1] ?? label + ' 전체'}</span>
      <Icon name="down" size={14} />
      <select aria-label={label + ' 필터'} value={value} onChange={(e) => onChange(e.target.value as T)}>
        <option value="all">{label} 전체</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )
}

export function LogView(props: Props) {
  const { live, loadHistory, snap, initialWho, initialProject } = props
  const [view, setView] = useState<(typeof VIEWS)[number]>('오늘 기록')
  const [chosen, setFilter] = useState<JournalFilter>({ ...NO_FILTER, status: props.guide ? 'guide' : 'all', who: initialWho ?? 'all', project: initialProject ?? 'all' })
  const title = (
    <div className="page-heading">
      <h2>근무일지</h2>
      {live && (
        <div className="page-tabs" role="group" aria-label="근무일지 보기">
          {VIEWS.map((label) => (
            <button key={label} type="button" aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>
          ))}
        </div>
      )}
    </div>
  )
  return (
    <main className="hq-pages">
      {live && view === '날짜별 통계'
        ? <DailyStats live={live} past={snap.past} loadHistory={loadHistory}>{title}</DailyStats>
        : <TodayLog {...props} chosen={chosen} setFilter={setFilter}>{title}</TodayLog>}
    </main>
  )
}

interface TodayProps extends Props {
  chosen: JournalFilter
  setFilter: (next: JournalFilter) => void
  children: ReactNode
}

function TodayLog({ snap, now, projects, live, chosen, setFilter, children, onSelect, onProject, onReplay }: TodayProps) {
  const zone = useRef<HTMLDivElement>(null)
  const ledger = useRef<HTMLOListElement>(null)
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])
  const filter = chosen.project !== 'all' && !names.has(chosen.project) ? { ...chosen, project: 'all' } : chosen
  const owner = useMemo(() => ownerLog(live?.ownerSignals ?? []), [live?.ownerSignals])
  const rows = useMemo(() => journalRows(snap.past, owner, filter), [snap.past, owner, filter])
  const requests = owner.filter((e) => e.status === 'working')
  const summary = useMemo(() => workSummary(snap.past, now), [snap.past, now])
  const longest = Math.max(1, ...STAFF.map((s) => summary[s.id].minutes))
  const filtered = filter.who !== 'all' || filter.status !== 'all' || filter.project !== 'all'

  function select(change: Partial<JournalFilter>) {
    const next = { ...filter, ...change }
    // 사장님 기록은 프로젝트와 연결하지 않는다. 방금 선택한 조건을 우선한다.
    if (change.who === 'owner') next.project = 'all'
    if (change.project && change.project !== 'all' && next.who === 'owner') next.who = 'all'
    setFilter(next)
    ledger.current?.scrollTo(0, 0)
  }
  function toggleMember(who: RoleId | 'owner') {
    select({ who: filter.who === who ? 'all' : who })
    zone.current?.scrollIntoView({ block: 'start' })
  }
  const empty = filtered ? '조건에 맞는 기록이 없어요.'
    : live?.link === 'connecting' ? '오늘 기록을 불러오는 중이에요.'
    : live?.link === 'lost' ? '연결이 끊겨 기록을 받을 수 없어요.' : '아직 오늘 기록이 없어요.'

  return (
    <>
      <div className="page-zone journal-zone" ref={zone}>
        {children}
        <section className="journal-panel" aria-label="오늘 기록">
          <div className="ledger-title">
            <h3><Icon name="calendar" size={19} />{live ? dateLabel.format(live.base) : '데모 기록'}</h3>
            {live && <button type="button" className="reel-link" disabled={!onReplay} onClick={onReplay}>
              <Icon name="reset" size={16} />오늘 다시보기
            </button>}
            <span>{live ? '한국 시각' : formatClock(now) + '까지'}</span>
          </div>
          <div className="log-filters">
            <LogSelect<JournalFilter['who']> label="직원" icon="user" value={filter.who} onChange={(who) => select({ who })}
              options={[live ? ['owner', '사장님'] : ['main', '메인 세션'], ...STAFF.map((s): [RoleId, string] => [s.id, s.title])]} />
            <LogSelect<JournalFilter['status']> label="상태" icon="activity" value={filter.status} onChange={(status) => select({ status })}
              options={[...STATUSES.filter((s) => !live || s !== 'unknown').map((s): [Status, string] => [s, s === 'idle' ? '세션 종료' : STATUS_META[s].label]),
                ...(live ? [['guide', 'Guide 학습'] as ['guide', string]] : [])]} />
            <LogSelect label="프로젝트" icon="projects" value={filter.project} onChange={(project) => select({ project })}
              options={Array.from(names)} />
            {filtered && (
              <button type="button" className="log-clear" title="필터 초기화" aria-label="필터 초기화" onClick={() => select(NO_FILTER)}>
                <Icon name="reset" size={16} />
              </button>
            )}
            <span className="log-count" role="status">
              {!filtered && '총 '}<b>{rows.length}</b>{filtered && ' / ' + (snap.past.length + owner.length)}건
            </span>
          </div>
          {rows.length ? (
            <ol className="ledger" aria-label="활동 내역" ref={ledger}>
              {rows.map((row, i) => {
                const { role, project } = row
                const label = roleName(role)
                const name = project && names.get(project)
                const avatar = <>{role && <Sprite id={role} scale={1.1} />}{label}</>
                return (
                  <li key={i} style={{ color: activityColor(row) }}>
                    <time>{formatClock(row.t)}</time>
                    <i aria-hidden="true" />
                    {role && role !== 'owner'
                      ? <button type="button" className="log-person" aria-haspopup="dialog" onClick={() => onSelect(role)}>{avatar}</button>
                      : <span className="log-person">{avatar}</span>}
                    <span className="log-action">{activityLabel(row)}</span>
                    {project && name ? (
                      <button type="button" className="log-project" title={name} onClick={() => onProject(project)}>
                        <Icon name={project === '비공개 프로젝트' ? 'lock' : 'projects'} size={15} />
                        <span>{name}</span><Icon name="arrow" size={13} />
                      </button>
                    ) : <span className="log-dash">—</span>}
                    {!live && row.task && <span className="log-task">{row.task}</span>}
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="page-empty" role="status">
              <Icon name="search" size={30} />{empty}
              {filtered && <button type="button" className="page-action" onClick={() => select(NO_FILTER)}>필터 초기화</button>}
            </div>
          )}
        </section>
      </div>

      <aside className="page-rail journal-rail" aria-label="오늘 활동 집계">
        {live && (
          <section>
            <div className="panel-heading"><h2><Icon name="crown" />사장님 활동</h2></div>
            <button type="button" className="owner-summary" aria-pressed={filter.who === 'owner'} onClick={() => toggleMember('owner')}>
              <img src={ownerDesk} className="pixel" alt="" width={145} height={78} />
              <span>
                <span>요청 <b>{requests.length}<small>건</small></b></span>
                <span>그중 Guide <b>{requests.filter((r) => r.guide).length}<small>건</small></b></span>
              </span>
            </button>
          </section>
        )}
        <section className="work-hours">
          <div className="panel-heading"><h2><Icon name="clock" />직원별 근무 시간</h2><span>{live ? '오늘 · 추정' : '오늘'}</span></div>
          <ul>
            {STAFF.map((s) => {
              const { minutes, count } = summary[s.id]
              return (
                <li key={s.id}>
                  <button type="button" data-summary={s.id} aria-pressed={filter.who === s.id} onClick={() => toggleMember(s.id)}>
                    <Sprite id={s.id} scale={1.1} />
                    <span className="work-info">
                      <span>{s.title}<strong>{formatDuration(minutes)}</strong></span>
                      <span>
                        <span className="work-bar" aria-hidden="true"><i style={{ width: (minutes / longest) * 100 + '%', background: s.accent }} /></span>
                        {count}세션
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </aside>
    </>
  )
}
