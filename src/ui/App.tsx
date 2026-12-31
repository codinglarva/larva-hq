import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import logo from '../assets/logo.svg'
import type { RoleId } from '../assets/staff'
import { DONE_LINGER } from '../data/live'
import { mockFeed } from '../data/mockFeed'
import { demoSource, type Link, type LiveFeed, type OfficeSource } from '../data/source'
import { supabaseFeed } from '../data/supabaseFeed'
import { formatClock, snapshot } from '../domain/derive'
import type { OwnerAction } from '../office/paintOwner'
import { Icon, SkyIcon } from './Icon'
import { OwnerPreview } from './OwnerPreview'
import { LogView } from './LogView'
import { OfficeView } from './OfficeView'
import { ProjectsView } from './ProjectsView'
import { SidePanel } from './SidePanel'
import { StaffDetail } from './StaffDetail'
import { SoundSettings } from './SoundSettings'
import { useLive, type Live } from './useLive'
import './pages.css'
import { usePlayback, type Playback } from './usePlayback'

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
const motionReduced = () => motionPreference.matches
function watchMotion(notify: () => void) {
  motionPreference.addEventListener('change', notify)
  return () => motionPreference.removeEventListener('change', notify)
}

/** ?t=45 로 시작 시각(분)을, ?pause=1 로 멈춘 채 시작하도록 정할 수 있다. */
function readQuery(end: number) {
  const q = new URLSearchParams(location.search)
  const t = Number(q.get('t') ?? 0)
  return { start: Number.isFinite(t) ? Math.min(Math.max(t, 0), end) : 0, paused: q.has('pause') }
}

type View = 'office' | 'projects' | 'log'
const VIEWS: { id: View; label: string }[] = [
  { id: 'office', label: '사옥' },
  { id: 'projects', label: '프로젝트' },
  { id: 'log', label: '근무일지' },
]

const BUTTON = 'h-8 whitespace-nowrap rounded border border-line2 bg-panel2 px-3 text-sm hover:border-leaf'

const LINK_META: Record<Link, { label: string; color: string }> = {
  connecting: { label: '연결 중', color: '#e0b34a' },
  open: { label: 'LIVE', color: '#aded84' },
  lost: { label: '연결 끊김', color: '#e5645f' },
}

/** 옵션이 없으면 Supabase의 실제 기록이다. ?demo 와 데모 재생 옵션(?t, ?pause)은 데모, ?live=mock 은 모의 기록, ?live=manual 은 빈 실시간 화면을 연다. */
function liveFeed(): LiveFeed | null {
  const q = new URLSearchParams(location.search)
  const mode = q.get('live')
  if (mode === 'mock' || mode === 'manual') return mockFeed(mode === 'mock')
  return q.has('demo') || q.has('t') || q.has('pause') ? null : supabaseFeed()
}

export function App() {
  const live = useMemo(liveFeed, [])
  return live ? <LiveApp feed={live} /> : <DemoApp />
}

function DemoApp() {
  const source = demoSource
  const query = useMemo(() => readQuery(source.end), [source.end])
  const play = usePlayback(source.end, query.start, !query.paused && !motionReduced())
  return <Shell source={source} play={play} />
}

/** 연결을 기다리는 동안에도 실제 사옥을 유지한다. */
function LiveApp({ feed }: { feed: LiveFeed }) {
  const live = useLive(feed)
  return <Shell source={live.source} play={live.play} live={live} loadHistory={feed.loadHistory} />
}

/** link가 있으면 실시간 화면이다 */
function Shell({ source, play, live, loadHistory }: { source: OfficeSource; play: Playback; live?: Live; loadHistory?: LiveFeed['loadHistory'] }) {
  const reducedMotion = useSyncExternalStore(watchMotion, motionReduced, motionReduced)
  const link = live?.link
  const projects = source.projects
  const snap = useMemo(() => snapshot(source.events, projects, play.now, link ? DONE_LINGER : undefined), [source, projects, play.now, link])
  const [page, setPage] = useState<{ view: View; role?: RoleId; project?: string; key: number }>({ view: 'office', key: 0 })
  const { view } = page
  const [selected, setSelected] = useState<RoleId | null>(null)
  const [highlight, setHighlight] = useState<RoleId | null>(null)
  const [expanded, setExpanded] = useState(false)
  // 같은 동작을 다시 눌러도 데모 애니메이션은 처음부터 재생한다.
  const [preview, setPreview] = useState<{ action: OwnerAction }>({ action: 'work' })
  const night = play.now < -180 || play.now >= 570
  const navigate = (next: View, target: { role?: RoleId; project?: string } = {}) => {
    setSelected(null)
    setHighlight(null)
    setExpanded(false)
    // 같은 탭에서 사원증으로 다시 이동할 때에도 이전 필터를 남기지 않는다.
    setPage((prev) => ({ view: next, ...target, key: prev.key + 1 }))
  }

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selected && !document.querySelector('#sound-panel:popover-open')) setExpanded(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [expanded, selected])

  return (
    <div className="flex h-dvh flex-col">
      <header className="hq-header" hidden={expanded} data-office={view === 'office'}>
        <h1 className="hq-brand">
          <img src={logo} alt="" className="pixel" />
          <span>Larva <b>HQ</b></span>
        </h1>
        <nav aria-label="화면">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-current={view === v.id ? 'page' : undefined}
              onClick={() => navigate(v.id)}
            >
              <Icon name={v.id} size={19} />{v.label}
            </button>
          ))}
        </nav>
        <div className="hq-meta">
          {link ? (
            <span role="status" className="hq-link" style={{ color: LINK_META[link].color }}>
              <i aria-hidden="true" />{LINK_META[link].label}
            </span>
          ) : <span className="hq-link text-wood">데모</span>}
          <time title="한국 시각"><SkyIcon night={night} />{formatClock(play.now)}</time>
        </div>
      </header>
      <SoundSettings
        staff={snap.staff}
        period={live?.base ?? play.jump}
        active={live ? link === 'open' : play.playing}
        expanded={expanded}
        office={view === 'office'}
      />
      <button
        className="hq-zoom"
        hidden={view !== 'office'}
        type="button"
        onClick={() => {
          setHighlight(null)
          setExpanded(!expanded)
        }}
        aria-label={expanded ? '사옥 축소' : '사옥 확대'}
        aria-pressed={expanded}
      >
        <Icon name={expanded ? 'reduce' : 'expand'} size={21} />
      </button>
      {view === 'projects' && (
        <ProjectsView
          key={page.key}
          snap={snap}
          projects={projects}
          initialProject={page.project}
          link={link}
          onSelect={setSelected}
          onHistory={(project) => navigate('log', { project })}
        />
      )}
      {view === 'log' && (
        <LogView
          snap={snap}
          now={play.now}
          projects={projects}
          key={page.key}
          initialWho={page.role}
          initialProject={page.project}
          live={live}
          loadHistory={loadHistory}
          onSelect={setSelected}
          onProject={(project) => navigate('projects', { project })}
        />
      )}
      {/* 다른 탭에서는 사옥의 상태만 갱신하고 장면은 다시 그리지 않는다. */}
      <main className="hq-office" hidden={view !== 'office'} data-expanded={expanded}>
        <OfficeView
          visible={view === 'office'}
          snap={snap}
          owner={live?.owner}
          preview={source.demo ? preview : undefined}
          now={play.now}
          jump={play.jump}
          speed={play.speed}
          playing={play.playing}
          reducedMotion={reducedMotion}
          highlight={selected ?? highlight}
          onHighlight={setHighlight}
          onSelect={setSelected}
        />
        {!expanded && (
          <SidePanel
            snap={snap}
            link={link}
            ownerSignals={live?.ownerSignals}
            highlight={highlight}
            onHighlight={setHighlight}
            onSelect={setSelected}
            onHistory={() => navigate('log')}
          />
        )}
      </main>
      {selected && (
        <StaffDetail
          id={selected}
          snap={snap}
          now={play.now}
          projects={projects}
          onClose={() => setSelected(null)}
          onHistory={() => navigate('log', { role: selected })}
        />
      )}
      {source.demo && !expanded && (
        <footer className="flex flex-none flex-wrap items-center gap-2 border-t border-line bg-panel px-3 py-2">
          <button type="button" className={`${BUTTON} w-20`} onClick={play.toggle}>
            {play.playing ? '일시정지' : '재생'}
          </button>
          <button type="button" className={`${BUTTON} w-12 font-mono`} onClick={play.cycleSpeed} aria-label={`재생 속도 ${play.speed}배`}>
            {play.speed}×
          </button>
          <button type="button" className={BUTTON} onClick={() => play.seek(0)}>
            처음으로
          </button>
          <OwnerPreview current={preview.action} onPlay={(action) => setPreview({ action })} />
          <input
            type="range"
            className="min-w-0 basis-full accent-leaf sm:ml-2 sm:flex-1"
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
