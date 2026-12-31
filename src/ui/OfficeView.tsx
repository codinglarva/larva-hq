import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BOARD_RECT, OFFICE_H, OFFICE_W, ZONES } from '../assets/layout'
import { STATUS_META } from '../assets/palette'
import { STAFF, type RoleId } from '../assets/staff'
import type { LiveOwner } from '../data/owner'
import { attentionRoles } from '../domain/derive'
import type { Snapshot } from '../domain/types'
import { OfficeScene } from '../office/OfficeScene'
import type { OwnerAction } from '../office/paintOwner'
import { OwnerPreview } from './OwnerPreview'

type Phase = 'loading' | 'ready' | 'error'

/** 2배 이상은 정수 배율을 유지하고, 좁은 화면에서는 사장실까지 보이도록 축소한다. */
function useOfficeScale(ref: React.RefObject<HTMLElement | null>): number {
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      if (!el.clientWidth || !el.clientHeight) return
      const fit = Math.min((el.clientWidth - 24) / OFFICE_W, (el.clientHeight - 24) / OFFICE_H)
      setScale(fit >= 2 ? Math.floor(fit) : fit >= 1 ? Math.floor(fit * 4) / 4 : Math.max(1 / 40, Math.floor(fit * 40) / 40))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return scale
}

interface Props {
  snap: Snapshot
  owner?: LiveOwner
  /** 09:00부터 지난 분 */
  now: number
  /** 값이 바뀌면 직원을 걷게 하지 않고 바로 배치한다 */
  jump: number
  speed: number
  /** false면 걷던 직원도 멈춘다 */
  playing: boolean
  reducedMotion: boolean
  selected: RoleId | null
  onSelect: (id: RoleId | null) => void
}

const TAG_H = 22
/** 밝은 바닥 위에서도 구역 이름이 읽히게 하는 어두운 테두리 */
const ZONE_SHADOW = '0 0 2px #0a1912, 0 0 2px #0a1912, 0 1px 3px #0a1912'

/** 이름표를 직원 위치에 붙인다. 서로 겹치면 위로 비켜 놓는다. 매 프레임 불리므로 React를 거치지 않는다. */
function placeTags(scene: OfficeScene, tags: Partial<Record<RoleId, HTMLSpanElement | null>>, scale: number): void {
  const placed: { x: number; y: number; w: number }[] = []
  const order = [...STAFF].sort((p, q) => scene.actors[q.id].y - scene.actors[p.id].y)
  for (const s of order) {
    const el = tags[s.id]
    if (!el) continue
    const a = scene.actors[s.id]
    let x = Math.round(a.x - a.dir * 12) * scale
    let y = (Math.round(a.y) - 24) * scale
    const w = el.offsetWidth
    // 긴 이름표가 머리 위 말풍선을 덮지 않게 말풍선 반대쪽으로 민다
    if (a.dir === 1) x = Math.min(x, (Math.round(a.x) + 6) * scale - w / 2)
    else x = Math.max(x, (Math.round(a.x) - 5) * scale + w / 2)
    for (let k = 0; k < 4; k++) {
      const hit = placed.find((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < TAG_H)
      if (!hit) break
      y = hit.y - TAG_H - 1
    }
    placed.push({ x, y, w })
    el.style.left = `${x}px`
    el.style.top = `${y}px`
  }
}

/** 데모가 시작하는 시각(09:00) */
const DAY_START = 9 * 60
/** ?sky=19:30 으로 창밖과 조명을 다른 시각으로 미리 볼 수 있다. */
const SKY_PREVIEW = (() => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('sky') ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
})()

export function OfficeView({ snap, owner, now, jump, speed, playing, reducedMotion, selected, onSelect }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<OfficeScene | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const scale = useOfficeScale(stageRef)
  const tagRefs = useRef<Partial<Record<RoleId, HTMLSpanElement | null>>>({})
  const scaleRef = useRef(scale)
  scaleRef.current = scale
  const lastJump = useRef(jump)

  useEffect(() => {
    const scene = new OfficeScene()
    let cancelled = false
    scene
      .init()
      .then(() => {
        if (cancelled) return scene.destroy()
        const canvas = scene.app.canvas
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', '사옥 장면. 직원별 상태는 바로 아래 목록에 있습니다.')
        canvas.className = 'pixel block h-full w-full'
        hostRef.current?.appendChild(canvas)
        sceneRef.current = scene
        scene.reducedMotion = reducedMotion
        scene.onFrame = () => placeTags(scene, tagRefs.current, scaleRef.current)
        setPhase('ready')
      })
      .catch(() => !cancelled && setPhase('error'))
    return () => {
      cancelled = true
      if (sceneRef.current === scene) {
        sceneRef.current = null
        scene.destroy()
      }
    }
  }, [reducedMotion])

  useEffect(() => {
    const scene = sceneRef.current
    if (phase !== 'ready' || !scene) return
    scene.clock = now
    scene.minuteOfDay = SKY_PREVIEW ?? DAY_START + now
    scene.speed = speed
    scene.paused = !playing
    scene.update(snap, lastJump.current !== jump)
    lastJump.current = jump
  }, [phase, snap, now, speed, jump, playing])

  const [preview, setPreview] = useState<OwnerAction | null>(null)
  // 실시간 사옥에서만 미리보기를 자동으로 닫는다. 새 신호가 오면 즉시 실제 동작으로 돌아간다.
  const liveState = owner?.state
  useEffect(() => { setPreview(null) }, [liveState, owner?.revision])
  useEffect(() => {
    if (!preview || !liveState) return
    const timer = setTimeout(() => setPreview(null), 8000)
    return () => clearTimeout(timer)
  }, [liveState, preview])
  const action = preview ?? liveState ?? 'work'
  useEffect(() => {
    if (phase === 'ready') sceneRef.current?.showOwner(action)
  }, [action, phase])

  const compact = scale < 1.5
  const alerts = attentionRoles(snap).filter((id) => id !== selected).slice(0, 2)
  const pick = (e: React.MouseEvent<HTMLDivElement>): RoleId | null => {
    const scene = sceneRef.current
    if (!scene) return null
    const box = e.currentTarget.getBoundingClientRect()
    return scene.actorAt((e.clientX - box.left) / scale, (e.clientY - box.top) / scale)
  }
  const mainBusy = snap.main.status !== 'idle'

  return (
    <div ref={stageRef} className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden bg-stage">
      {phase !== 'ready' && (
        <p className="absolute text-sub" role="status">
          {phase === 'loading' ? '사옥 불러오는 중…' : '사옥을 불러오지 못했습니다. 새로고침해 주세요.'}
        </p>
      )}
      {alerts.length > 0 && (
        <div className="absolute left-1/2 top-2.5 z-10 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-col items-center gap-1.5">
          {alerts.map((id) => {
            const st = snap.staff[id]
            const meta = STATUS_META[st.status]
            return (
              <button
                key={id}
                type="button"
                className="flex max-w-full items-center gap-2 whitespace-nowrap rounded border bg-bg px-3 py-1.5 text-[13px] font-semibold"
                style={{ color: meta.color, borderColor: meta.color }}
                onClick={() => onSelect(id)}
              >
                {STAFF.find((s) => s.id === id)!.title} · {meta.label}
                {st.task && <span className="truncate font-medium text-text">{st.task}</span>}
              </button>
            )
          })}
        </div>
      )}
      <div
        className="relative flex-none shadow-[0_0_0_2px_#23382c]"
        style={{ width: OFFICE_W * scale, height: OFFICE_H * scale, visibility: phase === 'ready' ? 'visible' : 'hidden' }}
        data-scale={scale}
      >
        {/* 마우스·터치용 지름길. 같은 선택을 옆 직원 목록의 버튼으로도 할 수 있다. */}
        <div
          ref={hostRef}
          className="h-full w-full"
          onClick={(e) => {
            const id = pick(e)
            if (id) onSelect(id)
          }}
          onMouseMove={(e) => {
            e.currentTarget.style.cursor = pick(e) ? 'pointer' : ''
          }}
        />
        <OwnerPreview scale={scale} action={action} onPlay={(next) => {
          if (next === action) sceneRef.current?.showOwner(next)
          setPreview(next)
        }} />
        <ul className="sr-only">
          {STAFF.map((s) => {
            const st = snap.staff[s.id]
            return (
              <li key={s.id}>
                {s.title}: {STATUS_META[st.status].label}
                {st.task ? `, ${st.task}` : ''}
                {st.sessions.length > 1 ? `, 세션 ${st.sessions.length}개` : ''}
              </li>
            )
          })}
          {mainBusy && (
            <li>
              메인 세션: {STATUS_META[snap.main.status].label}
              {snap.main.task ? `, ${snap.main.task}` : ''}
            </li>
          )}
        </ul>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[11px] font-semibold">
          {scale >= 2 &&
            ZONES.map((z) => (
              <span key={z.label} className="absolute whitespace-nowrap text-cream" style={{ left: z.x * scale, top: z.y * scale + 3, textShadow: ZONE_SHADOW }}>
                {z.label}
              </span>
            ))}
          {STAFF.map((s) => {
            const st = snap.staff[s.id]
            const meta = STATUS_META[st.status]
            const urgent = st.status === 'error' || st.status === 'waiting'
            return (
              <span
                key={s.id}
                data-tag={s.id}
                ref={(el) => {
                  tagRefs.current[s.id] = el
                }}
                className={`absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded ${
                  compact ? (selected === s.id ? 'outline-2 outline-offset-2 outline-leaf' : '') : `border bg-bg px-1.5 py-0.5 ${selected === s.id ? 'border-leaf' : 'border-line2'}`
                }`}
              >
                <i className="size-[7px] rounded-xs" style={{ background: meta.color }} />
                {!compact && s.short}
                {!compact && (urgent || st.sessions.length > 1) && (
                  <em className="font-medium not-italic text-sub">
                    {urgent ? meta.label : ''}
                    {st.sessions.length > 1 ? ` ×${st.sessions.length}` : ''}
                  </em>
                )}
              </span>
            )
          })}
          {mainBusy && (
            <span
              className="absolute flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded border border-line2 bg-bg px-1.5 py-0.5"
              style={{ left: (BOARD_RECT.x + BOARD_RECT.w / 2) * scale, top: 39 * scale }}
            >
              <i className="size-[7px] rounded-xs" style={{ background: STATUS_META[snap.main.status].color }} />
              {compact ? '메인' : `메인 세션 · ${snap.main.task ?? ''}`}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
