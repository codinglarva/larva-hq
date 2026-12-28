import { useMemo } from 'react'
import { demoSource, type OfficeSource } from '../data/source'
import { formatClock, snapshot } from '../domain/derive'
import { OfficeView } from './OfficeView'
import { usePlayback } from './usePlayback'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

/** ?t=45 로 시작 시각(분)을, ?pause=1 로 멈춘 채 시작하도록 정할 수 있다. */
function readQuery(end: number) {
  const q = new URLSearchParams(location.search)
  const t = Number(q.get('t') ?? 0)
  return { start: Number.isFinite(t) ? Math.min(Math.max(t, 0), end) : 0, paused: q.has('pause') }
}

const BUTTON = 'h-8 whitespace-nowrap rounded border border-line2 bg-panel2 px-3 text-sm hover:border-leaf'

export function App({ source = demoSource }: { source?: OfficeSource }) {
  const query = useMemo(() => readQuery(source.end), [source.end])
  const play = usePlayback(source.end, query.start, !query.paused && !reducedMotion)
  const snap = useMemo(() => snapshot(source.events, source.projects, play.now), [source, play.now])

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 flex-none items-center gap-3 border-b border-line bg-panel px-4">
        <h1 className="whitespace-nowrap text-lg font-bold">Larva HQ</h1>
        <span className="hidden whitespace-nowrap text-xs text-sub sm:inline">CodingLarva Studio 관제실</span>
        <span className="ml-auto whitespace-nowrap font-mono text-sm tabular-nums">{formatClock(play.now)}</span>
        {source.demo && <span className="whitespace-nowrap text-xs text-sub">데모 데이터</span>}
      </header>
      <OfficeView snap={snap} now={play.now} jump={play.jump} speed={play.speed} playing={play.playing} reducedMotion={reducedMotion} />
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
