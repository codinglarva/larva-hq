import { useEffect, useMemo, useRef, useState } from 'react'
import type { RoleId } from '../assets/staff'
import type { Link } from '../data/source'
import { formatClock, projectCards } from '../domain/derive'
import { STAGES, type Project, type Snapshot } from '../domain/types'
import { ActivityList, roleName, StaffStatus } from './Activity'
import { Icon } from './Icon'
import { ProjectCover } from './ProjectCover'
import { Sprite } from './Sprite'
import './projects.css'

interface Props {
  snap: Snapshot
  projects: Project[]
  link?: Link
  initialProject?: string
  onSelect: (id: RoleId) => void
  onHistory: (id: string) => void
}

type Card = ReturnType<typeof projectCards>[number]
const groups = ['전체', '진행 중', '대기 중'] as const

function ProjectDetail({ project, onSelect, onHistory }: Pick<Props, 'onSelect' | 'onHistory'> & { project: Card }) {
  const { id, name, stage, members, rows } = project
  const symbol = id === '비공개 프로젝트' ? 'lock' : id.startsWith('lo1_') ? 'screen' : 'branch'
  return (
    <>
      <section className="project-info">
        <h2><Icon name={symbol} size={25} />{name}</h2>
        {project.desc && <p>{project.desc}</p>}
        <div className="stage-line">최근 단계 <b>{stage ?? '시작 전'}</b></div>
        <ol aria-label="작업 단계">
          {STAGES.filter((s) => s !== '완료' || stage === s).map((s) => (
            <li key={s} aria-current={s === stage ? 'step' : undefined}>{s}</li>
          ))}
        </ol>
      </section>
      <section className="project-members">
        <div className="panel-heading">
          <h2><Icon name="staff" />참여 직원 <em>{members.length}</em></h2>
        </div>
        {members.length ? (
          <ul className="staff-list">
            {members.map(({ role, status }) => (
              <li key={role}>
                <button type="button" onClick={() => onSelect(role)} aria-haspopup="dialog">
                  <Sprite id={role} scale={1.2} />{roleName(role)}
                  <StaffStatus status={status} />
                </button>
              </li>
            ))}
          </ul>
        ) : <p>아직 참여한 직원이 없어요.</p>}
      </section>
      <section className="project-activity">
        <div className="panel-heading"><h2><Icon name="activity" />최근 활동</h2></div>
        {rows.length ? <ActivityList rows={rows} /> : <p>아직 활동이 없어요.</p>}
        <button className="page-action" type="button" onClick={() => onHistory(id)}>
          근무일지에서 보기 <Icon name="arrowRight" size={16} />
        </button>
      </section>
    </>
  )
}

/** 작은 화면에서는 카드를 누른 경우와 일지에서 넘어온 경우에만 상세를 띄운다. */
function ProjectDialog({ children, close }: { children: React.ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className="project-sheet" aria-label="프로젝트 상세" onCancel={close}
      onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <button type="button" aria-label="닫기" className="sheet-close" onClick={close}><Icon name="close" size={18} /></button>
      <div className="page-rail project-rail">{children}</div>
    </dialog>
  )
}

export function ProjectsView({ snap, projects, link, initialProject, onHistory, onSelect }: Props) {
  const [group, setGroup] = useState<(typeof groups)[number]>('전체')
  const [selected, setSelected] = useState(initialProject)
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 970px)').matches)
  const cards = useMemo(() => projectCards(snap, projects), [snap, projects])
  const visible = cards.filter(({ status }) => {
    if (group === '전체') return true
    if (group === '대기 중') return status === 'idle'
    return status !== 'idle' && status !== 'unknown'
  })
  // 상세를 읽는 중 상태가 바뀌어도 열린 창은 사용자가 닫을 때까지 유지한다.
  const current = (compact ? cards : visible).find((p) => p.id === selected)
  const detail = current ?? visible[0]
  const grid = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (selected && !current) setSelected(undefined)
  }, [selected, current])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 970px)')
    const update = () => {
      setCompact(media.matches)
      if (media.matches) setSelected(undefined)
    }
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (initialProject) grid.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  }, [initialProject])

  const panel = detail && <ProjectDetail project={detail} onSelect={onSelect} onHistory={onHistory} />
  const empty = cards.length ? '이 상태에 해당하는 프로젝트가 없어요.'
    : link === 'connecting' ? '프로젝트를 불러오는 중이에요.'
    : link === 'lost' ? '연결이 끊겨 프로젝트를 불러올 수 없어요.' : '아직 오늘 활동한 프로젝트가 없어요.'

  return (
    <main className="hq-pages">
      <div className="page-zone project-zone">
        <div className="page-heading">
          <h2>프로젝트 <em>{cards.length}</em></h2>
          <div className="page-tabs" role="group" aria-label="프로젝트 상태">
            {groups.map((label) => (
              <button key={label} type="button" aria-pressed={group === label} onClick={() => setGroup(label)}>{label}</button>
            ))}
          </div>
        </div>
        {visible.length ? (
          <div ref={grid} className="project-grid">
            {visible.map((p) => (
              <button type="button" key={p.id} className="project-card" data-project={p.id}
                aria-pressed={p.id === (compact ? current?.id : detail?.id)}
                aria-haspopup={compact ? 'dialog' : undefined} onClick={() => setSelected(p.id)}>
                <span className="cover"><ProjectCover id={p.id} /></span>
                <span className="card-body">
                  <span className="card-title"><strong>{p.name}</strong><StaffStatus status={p.status} /></span>
                  <span className="card-meta">
                    <Icon name="staff" size={16} />참여 {p.members.length}명
                    <i /><Icon name="clock" size={15} />
                    {p.rows.length ? <time>{formatClock(p.last)}</time> : '기록 없음'}
                    <Icon name="arrowRight" size={19} />
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : <div className="page-empty" role="status"><Icon name="projects" size={32} />{empty}</div>}
      </div>
      {!compact && panel && <aside className="page-rail project-rail" key={detail.id} aria-label="프로젝트 상세">{panel}</aside>}
      {compact && current && <ProjectDialog close={() => setSelected(undefined)}>{panel}</ProjectDialog>}
    </main>
  )
}
