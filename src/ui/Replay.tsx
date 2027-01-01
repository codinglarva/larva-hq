import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { makeReel, reelTime, stamp, timeOnReel, type Reel } from '../data/desk'
import type { Live } from './useLive'
import { activityColor, activityLabel, roleName } from './Activity'
import { Icon } from './Icon'

type Player = { reel: Reel; t: number; playing: boolean; speed: number; compact: boolean; jump: number }

export function useReplay(live: Live | undefined) {
  const [player, set] = useState<Player | null>(null)
  const open = () => {
    if (!live) return
    const reel = makeReel(live.base, live.play.now, live.source.events, live.ownerSignals)
    if (reel.marks.length) set({ reel, t: reel.start, playing: false, speed: 1, compact: true, jump: 1 })
  }
  const close = () => set(null)
  const change = (patch: Partial<Player>) => set(p => p && { ...p, ...patch })
  const seek = useCallback((t: number) => set(p => p && { ...p, t, playing: false, jump: p.jump + 1 }), [])
  const running = player?.playing
  const base = live?.base
  useEffect(() => { set(null) }, [base])
  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = Math.min(0.5, (now - last) / 1000)
      last = now
      // 탭이 숨겨진 동안 사옥을 혼자 끝까지 재생하지 않는다.
      if (document.hidden) return
      set(p => {
        if (!p?.playing || p.t >= p.reel.end) return p
        const seconds = timeOnReel(p.reel, p.t, p.compact) + dt * p.speed
        const t = reelTime(p.reel, seconds, p.compact)
        return { ...p, t }
      })
    }, 100)
    return () => clearInterval(timer)
  }, [running])
  useEffect(() => {
    if (running && player.t >= player.reel.end) {
      const timer = setTimeout(close, 1400)
      return () => clearTimeout(timer)
    }
  }, [running, player?.t, player?.reel.end])
  return { player: player?.reel.base === base ? player : null, open, close, change, seek }
}

type Controls = ReturnType<typeof useReplay>

export function ReplayButtons({ controls }: { controls: Controls }) {
  const { player, close, change, seek } = controls
  if (!player) return null
  const { reel, t, speed, playing, compact } = player
  const duration = timeOnReel(reel, reel.end, compact)
  return (
    <section className="replay-buttons" aria-label="다시보기 조작">
      <div className="replay-seek">
        <time>{stamp(t)}</time>
        <input type="range" min={0} max={duration} step="any" value={timeOnReel(reel, t, compact)}
          aria-label="재생 시각" aria-valuetext={stamp(t)} disabled={!duration}
          onChange={e => seek(reelTime(reel, Number(e.target.value), compact))} />
        <time>{stamp(reel.end)}</time>
      </div>
      <div className="replay-options">
        <button className="primary" type="button" onClick={() => {
          if (t >= reel.end && !playing) seek(reel.start)
          change({ playing: !playing })
        }}>{playing ? 'Ⅱ 정지' : '▶ 재생'}</button>
        <button type="button" onClick={() => change({ speed: speed === 4 ? 1 : speed * 2 })}
          aria-label={`재생 속도 ${speed}배`}>{speed}×</button>
        <button type="button" aria-pressed={compact} title="장면 사이를 1~3초로 압축하거나 시간 간격 그대로 재생합니다"
          onClick={() => change({ compact: !compact })}>{compact ? '시간 압축' : '정속 재생'}</button>
        <button type="button" onClick={close}>사옥 복귀 <Icon name="arrowRight" size={16} /></button>
      </div>
    </section>
  )
}

export function Scenes({ controls }: { controls: Controls }) {
  const { player, seek } = controls
  if (!player) return null
  const { marks } = player.reel
  const next = marks.findIndex(m => m.t > player.t)
  return <SceneList marks={marks} current={next === -1 ? marks.length : next} seek={seek} />
}

const SceneList = memo(function SceneList({ marks, current, seek }: {
  marks: Reel['marks']; current: number; seek: Controls['seek']
}) {
  const ref = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const list = ref.current
    const active = list?.querySelector<HTMLElement>('[aria-current]')
    if (!list || !active) return
    const top = active.offsetTop
    if (top < list.scrollTop || top + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 3
    }
  }, [current])
  return (
    <aside className="scene-rail">
      <h2><Icon name="reset" />오늘 다시보기</h2>
      <p>오늘 받은 신호로 재구성한 장면이에요. 기록을 누르면 그 시각으로 이동해요.</p>
      <ol ref={ref} className="scene-list">
        {marks.map((m, i) => (
          <li key={i}>
            <button type="button" aria-current={i + 1 === current ? 'step' : undefined} onClick={() => seek(m.t)}>
              <time>{stamp(m.t)}</time>
              <span>{roleName(m.role)} <b style={{ color: activityColor(m) }}>{activityLabel(m)}</b></span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  )
})
