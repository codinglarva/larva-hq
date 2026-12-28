import { useCallback, useEffect, useMemo, useState } from 'react'
import { dayBase, projectsOf, todayEvents } from '../data/live'
import type { Link, LiveFeed, OfficeSource, WireEvent } from '../data/source'
import type { Playback } from './usePlayback'

export interface Live {
  source: OfficeSource
  play: Playback
  link: Link
}

/**
 * 실시간 기록과 초 단위 시계. 평소에는 현재 시각을 따라가고(playing),
 * 막대로 지난 시각을 고르면 그 시각에 멈춘다. toggle로 다시 현재를 따라간다.
 */
export function useLive(feed: LiveFeed): Live {
  const [wire, setWire] = useState<WireEvent[]>([])
  const [link, setLink] = useState<Link>('connecting')
  const [ms, setMs] = useState(() => Date.now())
  const [pinned, setPinned] = useState<{ base: number; t: number } | null>(null)
  const [jump, setJump] = useState(0)

  useEffect(
    () =>
      feed.subscribe({
        events: (list) => setWire((prev) => [...prev, ...list]),
        link: setLink,
      }),
    [feed],
  )
  useEffect(() => {
    const id = setInterval(() => setMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const base = dayBase(ms)
  const events = useMemo(() => todayEvents(wire, base), [wire, base])
  const projects = useMemo(() => projectsOf(events), [events])
  const current = (ms - base) / 60000
  // 날짜가 바뀌면 어제 고른 시각은 버리고 현재를 따라간다
  const held = pinned?.base === base ? pinned.t : null
  const source = useMemo<OfficeSource>(() => ({ demo: false, projects, events, end: Math.floor(current) }), [projects, events, Math.floor(current)])

  const seek = useCallback(
    (t: number) => {
      setPinned({ base, t })
      setJump((j) => j + 1)
    },
    [base],
  )
  const toggle = useCallback(() => {
    setPinned(null)
    setJump((j) => j + 1)
  }, [])

  return {
    source,
    link,
    play: { now: held ?? current, playing: held === null, speed: 1, jump, toggle, cycleSpeed: () => {}, seek },
  }
}
