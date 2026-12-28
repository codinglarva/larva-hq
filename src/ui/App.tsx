import { useEffect, useMemo, useState } from 'react'
import type { RoleId } from '../assets/staff'
import { demoSource, type OfficeSource } from '../data/source'
import { formatClock, headerStats, snapshot } from '../domain/derive'
import { HeaderStats } from './HeaderStats'
import { LogView } from './LogView'
import { OfficeView } from './OfficeView'
import { ProjectsView } from './ProjectsView'
import { SidePanel } from './SidePanel'
import { usePlayback } from './usePlayback'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

/** ?t=45 로 시작 시각(분)을, ?pause=1 로 멈춘 채 시작하도록 정할 수 있다. */
function readQuery(end: number) {
  const q = new URLSearchParams(location.search)
  const t = Number(q.get('t') ?? 0)
  return { start: Number.isFinite(t) ? Math.min(Math.max(t, 0), end) : 0, paused: q.has('pause') }
}

/* 옆 패널은 1320px부터 사옥과 나란히 놓인다. 사옥 2배(960px)와 패널(320px)이 함께 들어가는 폭이다. */
type View = 'office' | 'projects' | 'log'
const VIEWS: { id: View; label: string }[] = [
  { id: 'office', label: '사옥' },
  { id: 'projects', label: '프로젝트' },
  { id: 'log', label: '근무일지' },
]

const BUTTON = 'h-8 whitespace-nowrap rounded border border-line2 bg-panel2 px-3 text-sm hover:border-leaf'

export function App({ source = demoSource }: { source?: OfficeSource }) {
  const query = useMemo(() => readQuery(source.end), [source.end])
  const play = usePlayback(source.end, query.start, !query.paused && !reducedMotion)
  const snap = useMemo(() => snapshot(source.events, source.projects, play.now), [source, play.now])
  const stats = useMemo(() => headerStats(snap), [snap])
  const [view, setView] = useState<View>('office')
  const [selected, setSelected] = useState<RoleId | null>(null)
  // 좁은 화면에서는 옆 패널이 사옥 위에 겹쳐 열린다
  const [drawer, setDrawer] = useState(false)
  const panelOpen = view === 'office' && (drawer || selected !== null)
  // 직원을 고르면 패널도 열어 둔다. 그래야 "직원 목록"으로 돌아갔을 때 목록이 남는다.
  const select = (id: RoleId | null) => {
    setSelected(id)
    if (id) {
      setDrawer(true)
      setView('office')
    }
  }
  const closePanel = () => {
    setSelected(null)
    setDrawer(false)
  }

  useEffect(() => {
    if (!panelOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selected) setSelected(null)
      else setDrawer(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [panelOpen, selected])

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex min-h-14 flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-panel px-4 py-2">
        <h1 className="whitespace-nowrap text-lg font-bold">Larva HQ</h1>
        <span className="hidden whitespace-nowrap text-xs text-sub xl:inline">CodingLarva Studio 관제실</span>
        {/* 좁은 화면에서는 화면 전환이 맨 아래 줄로 내려간다 */}
        <nav aria-label="화면" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-current={view === v.id ? 'page' : undefined}
              className={`h-8 flex-1 whitespace-nowrap rounded px-3 text-sm sm:flex-none ${
                view === v.id ? 'bg-panel2 font-semibold text-leaf' : 'text-sub hover:text-text'
              }`}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>
        {/* 좁은 화면에서는 통계가 둘째 줄로 내려간다 */}
        <div className="w-full max-sm:order-3 sm:ml-auto sm:w-auto">
          <HeaderStats stats={stats} />
        </div>
        <span className="ml-auto whitespace-nowrap font-mono text-sm tabular-nums sm:ml-0">{formatClock(play.now)}</span>
        {source.demo && <span className="hidden whitespace-nowrap text-xs text-sub sm:inline">데모 데이터</span>}
        <button type="button" className={`${BUTTON} min-[1320px]:hidden ${view === 'office' ? '' : 'invisible'}`} aria-expanded={panelOpen} aria-controls="side-panel" onClick={() => (panelOpen ? closePanel() : setDrawer(true))}>
          직원
        </button>
      </header>
      {view === 'projects' && <ProjectsView snap={snap} projects={source.projects} onSelect={select} />}
      {view === 'log' && <LogView snap={snap} now={play.now} projects={source.projects} />}
      {/* 사옥은 다른 화면을 볼 때도 살려 둔다. 돌아왔을 때 직원이 걷던 자리에서 이어진다. */}
      <div className={`relative min-h-0 flex-1 ${view === 'office' ? 'flex' : 'hidden'}`}>
        <OfficeView
          snap={snap}
          now={play.now}
          jump={play.jump}
          speed={play.speed}
          playing={play.playing}
          reducedMotion={reducedMotion}
          selected={selected}
          onSelect={select}
        />
        <aside
          id="side-panel"
          aria-label="직원 목록과 상세"
          className={`z-20 w-80 flex-none overflow-y-auto border-l border-line bg-panel max-[1320px]:absolute max-[1320px]:inset-y-0 max-[1320px]:right-0 max-[1320px]:max-w-full ${
            panelOpen ? '' : 'max-[1320px]:hidden'
          }`}
        >
          <SidePanel snap={snap} now={play.now} projects={source.projects} selected={selected} onSelect={select} />
        </aside>
      </div>
      {source.demo && (
        <footer className="flex h-12 flex-none items-center gap-2 border-t border-line bg-panel px-4">
          <button type="button" className={`${BUTTON} w-20`} onClick={play.toggle}>
            {play.playing ? '일시정지' : '재생'}
          </button>
          <button type="button" className={`${BUTTON} w-12 font-mono`} onClick={play.cycleSpeed} aria-label={`재생 속도 ${play.speed}배`}>
            {play.speed}×
          </button>
          <button type="button" className={BUTTON} onClick={() => play.seek(0)}>
            처음으로
          </button>
          <input
            type="range"
            className="ml-2 min-w-0 flex-1 accent-leaf"
            min={0}
            max={source.end}
            step={1}
            value={play.now}
            onChange={(e) => play.seek(Number(e.target.value))}
            aria-label="데모 시각"
            aria-valuetext={formatClock(play.now)}
          />
        </footer>
      )}
    </div>
  )
}
