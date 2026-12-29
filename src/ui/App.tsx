import { useEffect, useMemo, useState } from 'react'
import type { RoleId } from '../assets/staff'
import { DONE_LINGER } from '../data/live'
import { mockFeed } from '../data/mockFeed'
import { demoSource, type Link, type LiveFeed, type OfficeSource } from '../data/source'
import { supabaseFeed } from '../data/supabaseFeed'
import { formatClock, headerStats, snapshot } from '../domain/derive'
import { HeaderStats } from './HeaderStats'
import { LogView } from './LogView'
import { OfficeView } from './OfficeView'
import { ProjectsView } from './ProjectsView'
import { SidePanel } from './SidePanel'
import { useLive } from './useLive'
import { usePlayback, type Playback } from './usePlayback'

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

const LINK_META: Record<Link, { label: string; color: string }> = {
  connecting: { label: '연결 중', color: '#e0b34a' },
  open: { label: '실시간', color: '#aded84' },
  lost: { label: '연결 끊김', color: '#e5645f' },
}

/** 옵션이 없으면 Supabase의 실제 기록이다. ?demo 와 데모 재생 옵션(?t, ?pause)은 데모, ?live=mock 은 모의 기록, ?live=manual 은 빈 실시간 화면을 연다. */
function liveFeed(): { feed: LiveFeed; real: boolean } | null {
  const q = new URLSearchParams(location.search)
  const mode = q.get('live')
  if (mode === 'mock' || mode === 'manual') return { feed: mockFeed(mode === 'mock'), real: false }
  return q.has('demo') || q.has('t') || q.has('pause') ? null : { feed: supabaseFeed(), real: true }
}

export function App() {
  const live = useMemo(liveFeed, [])
  return live ? <LiveApp feed={live.feed} fallback={live.real} /> : <DemoApp />
}

function DemoApp() {
  const source = demoSource
  const query = useMemo(() => readQuery(source.end), [source.end])
  const play = usePlayback(source.end, query.start, !query.paused && !reducedMotion)
  return <Shell source={source} play={play} />
}

/** fallback이면 서버에 한 번도 붙지 못한 동안 데모를 보인다 */
function LiveApp({ feed, fallback }: { feed: LiveFeed; fallback: boolean }) {
  const live = useLive(feed)
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    if (live.link === 'open') setOpened(true)
  }, [live.link])
  if (fallback && !opened && live.link === 'lost') return <DemoApp />
  return <Shell source={live.source} play={live.play} link={live.link} />
}

/** link가 있으면 실시간 화면이다 */
function Shell({ source, play, link }: { source: OfficeSource; play: Playback; link?: Link }) {
  // 실시간에서 지난 시각을 볼 때는 그때까지 기록에 나온 프로젝트만 보인다
  const projects = useMemo(
    () => (link ? source.projects.filter((p) => source.events.some((e) => e.project === p.id && e.t <= play.now)) : source.projects),
    [source, play.now, link],
  )
  const snap = useMemo(() => snapshot(source.events, projects, play.now, link ? DONE_LINGER : undefined), [source, projects, play.now, link])
  const first = Math.floor(Math.min(source.events[0]?.t ?? source.end, source.end))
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
        {source.demo && (
          <span className="whitespace-nowrap text-xs text-sub">
            데모<span className="hidden sm:inline"> 데이터</span>
          </span>
        )}
        {link && (
          <span role="status" className="flex items-center gap-1.5 whitespace-nowrap text-xs" style={{ color: LINK_META[link].color }}>
            <i className="size-2 rounded-full" style={{ background: LINK_META[link].color }} aria-hidden="true" />
            {LINK_META[link].label}
          </span>
        )}
        <button type="button" className={`${BUTTON} min-[1320px]:hidden ${view === 'office' ? '' : 'invisible'}`} aria-expanded={panelOpen} aria-controls="side-panel" onClick={() => (panelOpen ? closePanel() : setDrawer(true))}>
          직원
        </button>
      </header>
      {view === 'projects' && <ProjectsView snap={snap} projects={projects} onSelect={select} />}
      {view === 'log' && <LogView snap={snap} now={play.now} projects={projects} showMain={source.demo} />}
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
        {link && source.events.length === 0 && (
          <p className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 whitespace-nowrap rounded border border-line2 bg-bg px-3 py-1.5 text-[13px] text-sub">
            {link === 'open' ? '오늘 기록이 아직 없습니다' : link === 'lost' ? '연결이 끊겨 기록을 받지 못하고 있습니다' : '기록을 불러오는 중입니다'}
          </p>
        )}
        <aside
          id="side-panel"
          aria-label="직원 목록과 상세"
          className={`z-20 w-80 flex-none overflow-y-auto border-l border-line bg-panel max-[1320px]:absolute max-[1320px]:inset-y-0 max-[1320px]:right-0 max-[1320px]:max-w-full ${
            panelOpen ? '' : 'max-[1320px]:hidden'
          }`}
        >
          <SidePanel snap={snap} now={play.now} projects={projects} showMain={source.demo} selected={selected} onSelect={select} />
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
      {link && (
        <footer className="flex h-12 flex-none items-center gap-2 border-t border-line bg-panel px-4">
          <button type="button" className={`${BUTTON} w-24`} onClick={play.toggle} disabled={play.playing}>
            {play.playing ? '현재 시각' : '현재로'}
          </button>
          <input
            type="range"
            className="ml-2 min-w-0 flex-1 accent-leaf"
            min={first}
            max={source.end}
            step={1}
            value={Math.floor(play.now)}
            onChange={(e) => play.seek(Number(e.target.value))}
            disabled={first >= source.end}
            aria-label="오늘 기록 시각"
            aria-valuetext={formatClock(play.now)}
          />
        </footer>
      )}
    </div>
  )
}
