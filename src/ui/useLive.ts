import { useEffect, useMemo, useState } from 'react'
import { dayBase, projectsOf, todayEvents } from '../data/live'
import { ownerAt, recentSignals, type OwnerState } from '../data/owner'
import type { Link, LiveFeed, OfficeSource, WireEvent } from '../data/source'
import type { Playback } from './usePlayback'

const NOOP = () => {}

export interface Live {
  source: OfficeSource
  play: Playback
  link: Link
  owner: OwnerState
  ownerSignals: WireEvent[]
  base: number
}

/** 실시간 기록과 초 단위 시계. 항상 현재 시각을 따라간다. */
export function useLive(feed: LiveFeed): Live {
  const [wire, setWire] = useState<WireEvent[]>([])
  const [signals, setSignals] = useState<WireEvent[]>([])
  const [link, setLink] = useState<Link>('connecting')
  const [ms, setMs] = useState(() => Date.now())

  useEffect(
    () =>
      feed.subscribe({
        events: (list) => {
          const staff = list.filter((e) => e.role !== 'owner')
          if (staff.length) setWire((prev) => [...prev, ...staff])
          const owner = list.filter((e) => e.role === 'owner')
          if (owner.length) setSignals((prev) => [...prev, ...owner])
          // 복구한 최신 기록도 연결 직후 첫 화면에 포함해 다음 시계 갱신에서 새 알림이 울리지 않게 한다.
          setMs(Date.now())
        },
        link: setLink,
      }),
    [feed],
  )
  useEffect(() => {
    const id = setInterval(() => {
      setMs(Date.now())
    }, 1000)
    return () => clearInterval(id)
  }, [])

  const base = dayBase(ms)
  // 날짜가 바뀌면 열린 탭에서도 전날의 상세 기록을 비운다.
  useEffect(() => {
    const keepToday = (items: WireEvent[]) => items.filter((item) => dayBase(item.at) >= base)
    setWire(keepToday)
    setSignals(keepToday)
  }, [base])
  const ownerSignals = useMemo(() => signals.filter((item) => dayBase(item.at) === base), [signals, base])
  const events = useMemo(() => todayEvents(wire, base), [wire, base])
  const projects = useMemo(() => projectsOf(events), [events])
  const owner = ownerAt(recentSignals(ownerSignals, ms), ms)
  const current = (ms - base) / 60000
  const source = useMemo<OfficeSource>(() => ({ demo: false, projects, events, end: Math.floor(current) }), [projects, events, Math.floor(current)])

  return { source, link, owner, ownerSignals, base, play: { now: current, playing: true, speed: 1, jump: 0, toggle: NOOP, cycleSpeed: NOOP, seek: NOOP } }
}
