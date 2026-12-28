import { useMemo } from 'react'
import { STAFF, SPRITE_H, SPRITE_W, type RoleId } from '../assets/staff'
import { formatClock, formatDuration, placeOf, workSummary } from '../domain/derive'
import { STAGES, type Place, type Project, type Snapshot, type Stage } from '../domain/types'
import { StatusLabel } from './StatusLabel'

const PLACE_LABEL: Record<Place, string> = { desk: '개인 책상', lounge: '휴게 공간', meeting: '회의 공간', review: '검수 공간' }
const SECTION = 'border-b border-line px-4 py-3.5'
const HEADING = 'mb-2 text-xs font-semibold text-dim'
const ROW = 'flex w-full items-center gap-2.5 rounded px-2 py-2 text-left'

function Sprite({ id, scale }: { id: RoleId; scale: number }) {
  const s = STAFF.find((x) => x.id === id)!
  return <img src={s.sprite} alt="" className="pixel flex-none" width={SPRITE_W * scale} height={SPRITE_H * scale} />
}

function StageSteps({ stage }: { stage: Stage }) {
  const at = STAGES.indexOf(stage)
  return (
    <ol className="mt-1.5 flex gap-1" aria-label={`작업 단계: ${stage}`}>
      {STAGES.map((name, i) => (
        <li
          key={name}
          className={`flex-1 rounded-xs py-0.5 text-center text-[11px] ${
            i === at ? 'bg-leaf font-semibold text-bg' : i < at ? 'bg-line2 text-text' : 'bg-panel2 text-dim'
          }`}
        >
          {name}
        </li>
      ))}
    </ol>
  )
}

function Timeline({ items }: { items: { key: string; time: number; status: Snapshot['main']['status']; project: string | null; task: string }[] }) {
  return (
    <ul>
      {items.map((x) => (
        <li key={x.key} className="flex gap-3 border-t border-line py-2 first:border-t-0 first:pt-0">
          <time className="flex-none font-mono text-xs leading-5 text-sub tabular-nums">{formatClock(x.time)}</time>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusLabel status={x.status} />
              {x.project && <span className="truncate text-xs text-sub">{x.project}</span>}
            </div>
            <div className="break-words">{x.task}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}

interface Props {
  snap: Snapshot
  now: number
  projects: Project[]
  selected: RoleId | null
  onSelect: (id: RoleId | null) => void
}

function StaffList({ snap, onSelect }: Pick<Props, 'snap' | 'onSelect'>) {
  return (
    <div className={SECTION}>
      <div className={`${ROW} mb-2 rounded-none border-b border-line pb-3`}>
        <span className="flex h-[26px] w-12 flex-none items-center justify-center">
          <span className="block h-5 w-9 border-2 border-[#6e4b2e] bg-cream" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">메인 세션</span>
          <span className="block truncate text-xs text-sub">{snap.main.task ?? '맡은 작업 없음'}</span>
        </span>
        <StatusLabel status={snap.main.status} />
      </div>
      <h2 className={HEADING}>직원 {STAFF.length}명</h2>
      <ul>
        {STAFF.map((s) => {
          const st = snap.staff[s.id]
          return (
            <li key={s.id}>
              <button type="button" className={`${ROW} hover:bg-panel2`} onClick={() => onSelect(s.id)} data-staff={s.id}>
                <Sprite id={s.id} scale={1} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {s.title}
                    {st.sessions.length > 1 && <span className="ml-1.5 font-mono text-xs text-sub">×{st.sessions.length}</span>}
                  </span>
                  <span className="block truncate text-xs text-sub">{st.task ?? (st.status === 'idle' ? '휴게 공간에서 대기 중' : '작업 내용 없음')}</span>
                </span>
                <StatusLabel status={st.status} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function StaffDetail({ snap, now, projects, id, onSelect }: Omit<Props, 'selected'> & { id: RoleId }) {
  const s = STAFF.find((x) => x.id === id)!
  const st = snap.staff[id]
  const summary = useMemo(() => workSummary(snap.past, now)[id], [snap.past, now, id])
  const history = useMemo(() => snap.past.filter((e) => e.role === id).slice(-6).reverse(), [snap.past, id])
  const projectName = (pid: string | null) => (pid ? (projects.find((p) => p.id === pid)?.name ?? pid) : null)
  const stage = st.project ? snap.projects[st.project]?.stage : null

  return (
    <>
      <div className={SECTION}>
        <button type="button" className="mb-3 text-xs text-sub hover:text-text" onClick={() => onSelect(null)}>
          ← 직원 목록
        </button>
        <div className="relative flex h-28 items-center justify-center rounded bg-panel2">
          <span className="absolute left-3 top-2 font-mono text-xs font-semibold" style={{ color: s.accent }}>
            {s.no}
          </span>
          <Sprite id={id} scale={3} />
        </div>
        <h2 className="mt-3 text-base font-bold">{s.title}</h2>
        <div className="mt-1 flex items-center gap-2.5">
          <span className="font-mono text-xs text-sub">{s.id}</span>
          <StatusLabel status={st.status} />
        </div>
      </div>
      <div className={SECTION}>
        <h3 className={HEADING}>현재 상태</h3>
        <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-2.5">
          <dt className="text-sub">현재 작업</dt>
          <dd className="min-w-0 break-words">{st.task ?? '배정된 작업 없음'}</dd>
          <dt className="text-sub">담당 프로젝트</dt>
          <dd className="min-w-0">
            {projectName(st.project) ?? '없음'}
            {stage && <StageSteps stage={stage} />}
          </dd>
          <dt className="text-sub">{st.status === 'idle' ? '대기 시간' : '실행 시간'}</dt>
          <dd className="tabular-nums">
            {formatDuration(now - st.since)} <span className="text-dim">· {formatClock(st.since)}부터</span>
          </dd>
          <dt className="text-sub">위치</dt>
          <dd>{PLACE_LABEL[placeOf(st)]}</dd>
          <dt className="text-sub">오늘 누적</dt>
          <dd className="tabular-nums">{summary.count ? `작업 ${summary.count}건 · ${formatDuration(summary.minutes)}` : '없음'}</dd>
        </dl>
      </div>
      {st.sessions.length > 1 && (
        <div className={SECTION}>
          <h3 className={HEADING}>진행 중인 세션 {st.sessions.length}개</h3>
          <Timeline
            items={st.sessions.map((x) => ({ key: x.session, time: x.since, status: x.status, project: projectName(x.project), task: x.task ?? '작업 내용 없음' }))}
          />
        </div>
      )}
      <div className={SECTION}>
        <h3 className={HEADING}>최근 근무 기록</h3>
        {history.length ? (
          <Timeline
            items={history.map((e) => ({
              key: `${e.t}-${e.session}`,
              time: e.t,
              status: e.status,
              project: projectName(e.project ?? null),
              task: e.task ?? (e.status === 'idle' ? '세션 종료' : '작업 내용 없음'),
            }))}
          />
        ) : (
          <p className="text-sub">아직 기록이 없습니다.</p>
        )}
      </div>
    </>
  )
}

/** 직원 목록과, 직원을 고르면 그 직원의 상세 정보 */
export function SidePanel(props: Props) {
  return props.selected ? <StaffDetail {...props} id={props.selected} /> : <StaffList snap={props.snap} onSelect={props.onSelect} />
}
