import { useMemo, useState, type ReactNode } from 'react'
import { STATUS_META } from '../assets/palette'
import { STAFF } from '../assets/staff'
import { journalRows, ownerLog, type JournalFilter } from '../data/ownerLog'
import type { WireEvent } from '../data/source'
import { NO_FILTER, formatClock, formatDuration, workSummary } from '../domain/derive'
import type { Project, Snapshot, Status } from '../domain/types'
import { StatusLabel } from './StatusLabel'

const STATUSES = Object.keys(STATUS_META) as Status[]
const VIEWS = ['오늘 기록', '날짜별 통계'] as const

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`${label} 필터`}>
      <span className="w-14 flex-none text-xs text-sub">{label}</span>
      <div className="scroll-x flex min-w-0 gap-1.5 py-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            className={`h-7 flex-none whitespace-nowrap rounded border px-2.5 text-xs ${
              value === o.value ? 'border-leaf bg-leaf font-semibold text-bg' : 'border-line2 bg-panel2 hover:border-leaf'
            }`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

interface Props {
  snap: Snapshot
  now: number
  showMain: boolean
  projects: Project[]
  ownerSignals?: WireEvent[]
  statistics?: ReactNode
  initialWho?: JournalFilter['who']
}

export function LogView({ statistics, ...today }: Props) {
  const [view, setView] = useState<(typeof VIEWS)[number]>('오늘 기록')
  return (
    <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">근무일지</h2>
        {statistics && (
          <div className="flex gap-1 rounded-md border border-line bg-panel p-1" role="group" aria-label="근무일지 보기">
            {VIEWS.map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={view === label}
                onClick={() => setView(label)}
                className="h-8 rounded px-3 text-sm text-sub hover:text-text aria-pressed:bg-panel2 aria-pressed:font-semibold aria-pressed:text-leaf"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {statistics && view === '날짜별 통계' ? statistics : <TodayLog {...today} />}
    </main>
  )
}

/** 오늘 기록은 사장님까지, 작업 시간은 직원만 집계한다. */
function TodayLog({ snap, now, projects, showMain, ownerSignals, initialWho = 'all' }: Props) {
  const [chosen, setFilter] = useState<JournalFilter>({ ...NO_FILTER, who: initialWho })
  // 고른 프로젝트가 목록에 없으면 그 필터는 쉬게 둔다
  const filter = useMemo(
    () => (chosen.project === 'all' || projects.some((p) => p.id === chosen.project) ? chosen : { ...chosen, project: 'all' }),
    [chosen, projects],
  )
  const owner = useMemo(() => ownerLog(ownerSignals ?? []), [ownerSignals])
  const rows = useMemo(() => journalRows(snap.past, owner, filter), [snap.past, owner, filter])
  const summary = useMemo(() => workSummary(snap.past, now), [snap.past, now])
  const longest = Math.max(1, ...STAFF.map((s) => summary[s.id].minutes))
  const filtered = filter.who !== 'all' || filter.status !== 'all' || filter.project !== 'all'
  const projectName = (id?: string) => (id ? (projects.find((p) => p.id === id)?.name ?? id) : null)

  return (
    <>
      <p className="mb-4 text-sub">{formatClock(now)}까지의 기록</p>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0" aria-label="기록">
          {/* 기록을 내려 읽는 동안에도 필터는 위에 남는다. 좁은 화면에서는 자리를 많이 차지해 같이 흘려보낸다. */}
          <div className="mb-3 flex flex-col gap-1.5 bg-bg py-2 md:sticky md:top-0 md:z-10">
            <Chips
              label="직원"
              value={filter.who}
              onChange={(v) => setFilter({ ...filter, who: v })}
              options={[
                { value: 'all', label: '전체' },
                ...(ownerSignals ? [{ value: 'owner' as const, label: '사장님' }] : []),
                ...STAFF.map((s) => ({ value: s.id, label: s.short })),
                ...(showMain ? [{ value: 'main' as const, label: '메인 세션' }] : []),
              ]}
            />
            <Chips
              label="상태"
              value={filter.status}
              onChange={(v) => setFilter({ ...filter, status: v })}
              options={[{ value: 'all', label: '전체' }, ...STATUSES.map((k) => ({ value: k, label: STATUS_META[k].label }))]}
            />
            <Chips
              label="프로젝트"
              value={filter.project}
              onChange={(v) => setFilter({ ...filter, project: v })}
              options={[{ value: 'all', label: '전체' }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
            />
          </div>
          <p className="mb-2 flex items-center gap-3 text-xs text-sub" role="status">
            {filtered ? `${snap.past.length + owner.length}건 중 ${rows.length}건` : `${rows.length}건`}
            {filtered && (
              <button type="button" className="underline hover:text-text" onClick={() => setFilter(NO_FILTER)}>
                필터 초기화
              </button>
            )}
          </p>
          {rows.length ? (
            <ol className="border-t border-line">
              {rows.map((e) => {
                const name = e.role === 'owner' ? '사장님' : STAFF.find((s) => s.id === e.role)?.title ?? '메인 세션'
                return (
                  <li key={`${e.t}-${e.role}-${e.session}-${e.status}`} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 border-b border-line py-2 md:grid-cols-[2.75rem_9rem_5.5rem_minmax(0,1fr)]">
                    <time className="font-mono text-xs leading-5 text-sub tabular-nums">{formatClock(e.t)}</time>
                    <div className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-2 md:contents">
                      <span className="truncate font-semibold">{name}</span>
                      <StatusLabel status={e.status} />
                    </div>
                    <div className="col-start-2 min-w-0 break-words md:col-start-4">
                      {e.task ?? (e.status === 'idle' ? '세션 종료' : '작업 내용 없음')}
                      {e.project && <span className="ml-2 whitespace-nowrap text-xs text-sub">{projectName(e.project)}</span>}
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="rounded-md border border-line px-4 py-8 text-center text-sub">
              {filtered ? '조건에 맞는 기록이 없습니다. 필터를 초기화해 보세요.' : '아직 오늘 기록이 없습니다.'}
            </p>
          )}
        </section>
        <section className="rounded-md border border-line bg-panel p-4 lg:sticky lg:top-0" aria-label="직원별 집계">
          <h3 className="mb-2 text-xs font-semibold text-dim">직원별 집계</h3>
          <ul>
            {STAFF.map((s) => {
              const x = summary[s.id]
              const on = filter.who === s.id
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={`block w-full rounded px-2 py-1.5 text-left hover:bg-panel2 ${on ? 'bg-panel2' : ''}`}
                    onClick={() => setFilter({ ...filter, who: on ? 'all' : s.id })}
                    data-summary={s.id}
                  >
                    <span className="flex justify-between gap-3">
                      <span className="truncate font-semibold">{s.title}</span>
                      <span className="flex-none text-xs leading-5 text-sub tabular-nums">{x.count ? `세션 ${x.count}개 · ${formatDuration(x.minutes)}` : '없음'}</span>
                    </span>
                    <span className="mt-1 block h-1.5 bg-line" aria-hidden="true">
                      <i className="block h-full" style={{ width: `${(x.minutes / longest) * 100}%`, background: s.accent }} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-dim">같은 세션에서 재개한 작업은 시간만 더합니다. 직원을 누르면 그 직원의 기록만 봅니다.</p>
        </section>
      </div>
    </>
  )
}
