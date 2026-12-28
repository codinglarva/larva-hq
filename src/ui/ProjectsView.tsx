import { STAFF, type RoleId } from '../assets/staff'
import type { Project, Snapshot } from '../domain/types'
import { Sprite } from './Sprite'
import { StageSteps } from './StageSteps'
import { StatusLabel } from './StatusLabel'

interface Props {
  snap: Snapshot
  projects: Project[]
  onSelect: (id: RoleId) => void
}

/** 프로젝트별 단계와 최근 작업, 참여한 직원 */
export function ProjectsView({ snap, projects, onSelect }: Props) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <h2 className="text-lg font-bold">프로젝트 현황</h2>
      <p className="mb-4 text-sub">프로젝트별 작업 단계와 참여한 직원</p>
      {projects.length === 0 && <p className="text-sub">등록된 프로젝트가 없습니다.</p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
        {projects.map((p) => {
          const st = snap.projects[p.id]
          const members = STAFF.filter((s) => st?.members.includes(s.id))
          return (
            <li key={p.id} className="rounded-md border border-line bg-panel p-4" data-project={p.id}>
              <h3 className="break-words text-base font-bold">{p.name}</h3>
              <p className="mb-3 text-sub">{p.desc}</p>
              <StageSteps stage={st?.stage ?? null} />
              <dl className="mt-3 grid grid-cols-[4.5rem_1fr] gap-x-3">
                <dt className="text-sub">최근 작업</dt>
                <dd className="min-w-0 break-words">{st?.task ?? '아직 시작 전'}</dd>
              </dl>
              <h4 className="mb-1.5 mt-3 text-xs font-semibold text-dim">참여 직원</h4>
              {members.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {members.map((s) => {
                    const here = snap.staff[s.id].sessions.find((x) => x.project === p.id)
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="flex items-center gap-2 rounded border border-line bg-bg py-1 pl-1 pr-2 hover:border-leaf"
                          onClick={() => onSelect(s.id)}
                          aria-label={`${s.title} 상세 보기`}
                        >
                          <Sprite id={s.id} scale={1} />
                          <span className="whitespace-nowrap text-xs font-semibold">{s.short}</span>
                          {/* 이 프로젝트를 맡은 세션 가운데 가장 급한 상태. 지금 다른 프로젝트만 하고 있으면 대기로 본다. */}
                          <StatusLabel status={here?.status ?? 'idle'} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-sub">아직 없음</p>
              )}
            </li>
          )
        })}
      </ul>
    </main>
  )
}
