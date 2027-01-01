import { useEffect, useMemo, useRef } from 'react'
import { STAFF, type RoleId } from '../assets/staff'
import { formatClock, formatDuration, placeOf, workSummary } from '../domain/derive'
import type { Place, Project, Snapshot } from '../domain/types'
import { Icon } from './Icon'
import { Sprite } from './Sprite'
import { StageSteps } from './StageSteps'
import { StatusLabel } from './StatusLabel'

const PLACE_LABEL: Record<Place, string> = { desk: '개인 책상', lounge: '휴게 공간', meeting: '회의 공간', review: '검수 공간' }
const SECTION = 'border-b border-line px-4 py-3.5'
const HEADING = 'mb-2 text-xs font-semibold text-dim'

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

const DESK_ITEMS: Record<RoleId, string> = {
  analyst: '클립보드', architect: '설계도', designer: '팔레트',
  implementer: '노트북', verifier: '돋보기', reviewer: '커피잔',
}

interface DetailProps {
  id: RoleId
  live: boolean
  snap: Snapshot
  now: number
  projects: Project[]
  onClose: () => void
  onHistory: () => void
}

export function StaffDetail({ snap, now, projects, id, live, onClose, onHistory }: DetailProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const s = STAFF.find((x) => x.id === id)!
  const st = snap.staff[id]
  const summary = useMemo(() => workSummary(snap.past, now)[id], [snap.past, now, id])
  const history = useMemo(() => snap.past.filter((e) => e.role === id).slice(-6).reverse(), [snap.past, id])
  const projectName = (pid: string | null) => (pid ? (projects.find((p) => p.id === pid)?.name ?? pid) : null)
  const stage = st.project ? snap.projects[st.project]?.stage : null

  return (
    <dialog
      ref={dialog}
      className="m-auto max-h-[86dvh] w-[420px] max-w-[92vw] overscroll-contain rounded-xl border border-line2 bg-panel text-text shadow-2xl backdrop:bg-black/65"
      aria-labelledby="detail-title"
      onCancel={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className={SECTION}>
        <div className="mb-3 flex items-center justify-between">
          <h2 id="detail-title" className="text-lg font-bold">{s.title}</h2>
          <button type="button" className="rounded-full bg-panel2 p-2 hover:text-leaf" onClick={onClose} aria-label="닫기">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="relative flex h-28 items-center justify-center rounded bg-panel2">
          <span className="absolute left-3 top-2 font-mono text-xs font-semibold" style={{ color: s.accent }}>
            {s.no}
          </span>
          <Sprite id={id} scale={3} />
        </div>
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
            {stage && (
              <div className="mt-1.5">
                <StageSteps stage={stage} />
              </div>
            )}
          </dd>
          {st.status !== 'unknown' && (
            <>
              <dt className="text-sub">{st.status === 'idle' || st.status === 'waiting' ? '대기 시간' : '상태 유지'}</dt>
              <dd className="tabular-nums">
                {formatDuration(now - st.since)} <span className="text-dim">· {formatClock(st.since)}부터</span>
              </dd>
            </>
          )}
          {st.lastSignal != null && (
            <>
              <dt className="text-sub">마지막 신호</dt>
              <dd className="tabular-nums">{formatClock(st.lastSignal)} · {now - st.lastSignal < 1 ? '방금' : formatDuration(now - st.lastSignal) + ' 전'}</dd>
            </>
          )}
          <dt className="text-sub">위치</dt>
          <dd>{PLACE_LABEL[placeOf(st)]}</dd>
          <dt className="text-sub">책상 소품</dt>
          <dd>{DESK_ITEMS[id]}</dd>
          <dt className="text-sub">오늘 누적</dt>
          <dd className="tabular-nums">{summary.count ? `세션 ${summary.count}개 · ${formatDuration(summary.minutes)}${live ? ' (추정)' : ''}` : '없음'}</dd>
        </dl>
      </div>
      {st.sessions.length > 1 && (
        <div className={SECTION}>
          <h3 className={HEADING}>세션 현황 {st.sessions.length}개</h3>
          <Timeline
            items={st.sessions.map((x) => ({ key: x.session, time: x.lastSignal ?? x.since, status: x.status, project: projectName(x.project), task: x.task ?? '작업 내용 없음' }))}
          />
        </div>
      )}
      <div className={SECTION}>
        <h3 className={HEADING}>최근 근무 기록</h3>
        {history.length ? (
          <Timeline
            items={history.map((e) => ({
              key: `${e.t}-${e.session}-${e.status}`,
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
      <button type="button" className="flex w-full items-center justify-center gap-2 p-4 font-semibold text-leaf hover:bg-panel2" onClick={onHistory}>
        오늘 근무 기록 <Icon name="arrow" size={16} />
      </button>
    </dialog>
  )
}
