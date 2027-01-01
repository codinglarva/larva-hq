import { useEffect, useRef, useState } from 'react'
import { awaySummary } from '../data/desk'
import { dayBase } from '../data/live'
import { formatClock } from '../domain/derive'
import type { Snapshot } from '../domain/types'
import type { RoleId } from '../assets/staff'
import { roleName } from './Activity'
import { Icon } from './Icon'
import type { Live } from './useLive'
import owner from '../assets/sprites/owner.svg'
import './desk.css'

const lastVisit = 'larva-hq:last-visit:v1'
function previousVisit() {
  try { return Number(localStorage.getItem(lastVisit)) || null } catch { return null }
}

/** 기록을 불러온 후에만 복귀 요약을 계산한다. 저장하는 값은 탭을 떠난 시각 하나다. */
export function useReturn(connected: boolean, base?: number) {
  const [interval, setVisit] = useState<{ from: number; until: number } | null>(null)
  const left = useRef<number | null>(null)
  const online = useRef(connected)
  const returnToTab = () => {
    if (!online.current || document.hidden || !left.current) return
    setVisit({ from: left.current, until: Date.now() })
    left.current = null
  }
  useEffect(() => {
    if (base === undefined) return
    const mode = new URLSearchParams(location.search).get('live')
    const real = mode !== 'mock' && mode !== 'manual'
    const leave = () => {
      if (!online.current) return
      left.current ??= Date.now()
      if (real) {
        try { localStorage.setItem(lastVisit, String(left.current)) } catch { /* 현재 탭만 사용 */ }
      }
    }
    const change = () => document.hidden ? leave() : returnToTab()
    left.current = real ? previousVisit() : null
    setVisit(null)
    document.addEventListener('visibilitychange', change)
    addEventListener('pagehide', leave)
    addEventListener('pageshow', change)
    return () => {
      document.removeEventListener('visibilitychange', change)
      removeEventListener('pagehide', leave)
      removeEventListener('pageshow', change)
    }
  }, [base])
  useEffect(() => {
    online.current = connected
    if (connected) returnToTab()
  }, [connected, base])
  return { interval, dismiss: () => setVisit(null) }
}

type Action = 'paper' | 'alert' | 'guide' | 'replay' | 'menu'
export type Room = {
  unread: boolean
  urgent?: 'waiting' | 'error'
  hasHistory: boolean
  act: (action: Action) => void
}

export function ReturnCard({ visit, live, snap, onSelect }: {
  visit: ReturnType<typeof useReturn>; live: Live; snap: Snapshot; onSelect: (id: RoleId) => void
}) {
  const { interval, dismiss } = visit
  if (!interval || live.link !== 'open') return null
  const { from, until } = interval
  if (dayBase(until) !== live.base) return null
  const summary = awaySummary(snap, live.base, from, until)
  if (!summary) return null
  const { count, urgent } = summary
  const first = urgent[0]
  const error = first && snap.staff[first].status === 'error'
  const clock = (ms: number) => formatClock((ms - live.base) / 60000)
  return (
    <section className="return-card" aria-label="자리 비운 사이">
      <img src={owner} className="pixel" alt="" />
      <div>
        <h2>자리 비운 사이 <time>{clock(from)} – {clock(until)}</time></h2>
        <p>{count > 0 && <>업무 <b>{count}건</b>이 끝났어요. </>}
          {first && <><strong>{roleName(first)}{urgent.length > 1 && ` 외 ${urgent.length - 1}명`}</strong>
            {urgent.length > 1 ? '의 상태를 확인해 주세요.' : error ? '에게 오류가 발생했어요.' : ' · 입력 대기 중이에요.'}</>}
        </p>
      </div>
      {first && <button type="button" onClick={() => onSelect(first)}>{error ? '오류' : '대기'} 확인 <Icon name="arrowRight" size={16} /></button>}
      <button type="button" aria-label="복귀 요약 닫기" onClick={dismiss}><Icon name="close" size={17} /></button>
    </section>
  )
}

const items = [
  { id: 'alert', icon: 'activity', name: '호출등', label: '응답이 필요한 직원', box: [525, 114, 22, 21] },
  { id: 'guide', icon: 'book', name: '책갈피', label: '오늘의 Guide 기록', box: [530, 136, 28, 19] },
  { id: 'replay', icon: 'clock', name: '탁상시계', label: '오늘 다시보기', box: [600, 139, 25, 32] },
  { id: 'paper', icon: 'log', name: '신문', label: '애벌레일보', box: [501, 124, 24, 28] },
] as const

export function RoomObjects({ room, scale }: { room: Room; scale: number }) {
  const { act, unread, urgent, hasHistory } = room
  const compact = scale < 1.18
  return (
    <div className="room-objects">
      {unread && <i className="room-unread" aria-hidden="true" />}
      {urgent && <i className="room-lamp" data-kind={urgent} aria-hidden="true" />}
      {hasHistory && <i className="room-clock" aria-hidden="true" />}
      {compact ? <button type="button" aria-label="사장실 소품 보기" className="whole-room" onClick={() => act('menu')} />
        : items.map(({ id, box: [x, y, w, h], name, label }) => (
          <button type="button" key={id} aria-label={name + ' · ' + label} onClick={() => act(id)}
            style={{ left: x * scale, top: y * scale, width: w * scale, height: h * scale }}>
            <span>{label}</span>
          </button>
        ))}
    </div>
  )
}

export function RoomMenu({ room, onClose }: { room: Room; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label="사장실 메뉴" className="room-menu" onCancel={onClose}
      onClick={e => { if (e.target === ref.current) onClose() }}>
      <div>
        <div className="panel-heading">
          <h2><Icon name="crown" />사장실</h2>
          <button type="button" aria-label="닫기" onClick={onClose}><Icon name="close" /></button>
        </div>
        {items.map(({ id, icon, name, label }) => {
          const note = id === 'alert' && !room.urgent ? '지금은 요청이 없어요'
            : id === 'replay' && !room.hasHistory ? '오늘 기록이 없어요' : ''
          return (
            <button key={id} type="button" className="menu-item" disabled={!!note} onClick={() => room.act(id)}>
              <Icon name={icon} /><span>{name}</span><b>{note || label}</b>
              {id === 'paper' && room.unread && <em>새 호</em>}
            </button>
          )
        })}
      </div>
    </dialog>
  )
}
