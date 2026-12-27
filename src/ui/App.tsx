import { useMemo } from 'react'
import { demoSource, type OfficeSource } from '../data/source'
import { formatClock, snapshot } from '../domain/derive'
import { OfficeView } from './OfficeView'

/** 슬라이스 1은 재생기가 없어서 한 시각의 상태만 보여준다. ?t=45 처럼 분 단위로 바꿀 수 있다. */
function initialTime(end: number): number {
  const t = Number(new URLSearchParams(location.search).get('t') ?? 31)
  return Number.isFinite(t) ? Math.min(Math.max(t, 0), end) : 31
}

export function App({ source = demoSource }: { source?: OfficeSource }) {
  const now = useMemo(() => initialTime(source.end), [source.end])
  const snap = useMemo(() => snapshot(source.events, source.projects, now), [source, now])

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 flex-none items-center gap-3 border-b border-line bg-panel px-4">
        <h1 className="whitespace-nowrap text-lg font-bold">Larva HQ</h1>
        <span className="hidden whitespace-nowrap text-xs text-sub sm:inline">CodingLarva Studio 관제실</span>
        <span className="ml-auto whitespace-nowrap font-mono text-sm tabular-nums">{formatClock(now)}</span>
        {source.demo && <span className="whitespace-nowrap text-xs text-sub">데모 데이터</span>}
      </header>
      <OfficeView snap={snap} />
    </div>
  )
}
