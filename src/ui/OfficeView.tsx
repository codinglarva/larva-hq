import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BOARD_RECT, OFFICE_H, OFFICE_W } from '../assets/layout'
import { STATUS_META } from '../assets/palette'
import { STAFF, type RoleId } from '../assets/staff'
import type { OwnerState } from '../data/owner'
import { attentionRoles } from '../domain/derive'
import type { Snapshot } from '../domain/types'
import { RoomObjects, type Room } from './FrontDesk'
import { OfficeScene } from '../office/OfficeScene'
import { BUBBLE_RADIUS, bubbleOffset } from '../office/paintActors'
import { deskPropBounds } from '../office/deskProps'
import { OWNER_ACTIONS, type OwnerAction } from '../office/paintOwner'

type Phase = 'loading' | 'ready' | 'error'

/** 사장실까지 포함한 장면을 같은 비율로 맞추고 이름표와 포인터에도 같은 배율을 쓴다. */
function useOfficeScale(ref: React.RefObject<HTMLElement | null>): number {
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      if (!el.clientWidth || !el.clientHeight) return
      setScale(Math.min(el.clientWidth / OFFICE_W, el.clientHeight / OFFICE_H))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return scale
}

interface Props {
  room?: Room
  visible: boolean
  snap: Snapshot
  preview?: { action: OwnerAction }
  owner?: OwnerState
  /** 09:00부터 지난 분 */
  now: number
  /** 값이 바뀌면 직원을 걷게 하지 않고 바로 배치한다 */
  jump: number
  speed: number
  /** false면 걷던 직원도 멈춘다 */
  playing: boolean
  reducedMotion: boolean
  highlight: RoleId | null
  onHighlight: (id: RoleId | null) => void
  onSelect: (id: RoleId) => void
}

const TAG_H = 22
/** 이름표를 직원 위치에 붙인다. 서로 겹치면 위로 비켜 놓는다. 매 프레임 불리므로 React를 거치지 않는다. */
function placeTags(scene: OfficeScene, tags: Partial<Record<RoleId, HTMLSpanElement | null>>, scale: number): void {
  const placed: { x: number; y: number; w: number }[] = []
  const order = [...STAFF].sort((p, q) => scene.actors[q.id].y - scene.actors[p.id].y)
  for (const s of order) {
    const el = tags[s.id]
    if (!el) continue
    const a = scene.actors[s.id]
    const hidden = a.moving && el.dataset.highlight !== 'true'
    if (el.hidden !== hidden) el.hidden = hidden
    if (hidden) continue
    let x = Math.round(a.x - a.dir * 8) * scale
    let y = (Math.round(a.y) - 24) * scale
    const w = el.offsetWidth
    // 실제 기호의 가장자리와 이름표 사이에 여백을 둔다.
    const edge = (Math.round(a.x) + a.dir * (bubbleOffset(a).dx - BUBBLE_RADIUS - 2)) * scale
    if (a.dir === 1) x = Math.min(x, edge - w / 2)
    else x = Math.max(x, edge + w / 2)
    x = Math.max(w / 2 + 1, Math.min(x, OFFICE_W * scale - w / 2 - 1))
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

export function OfficeView({ room, visible, snap, preview, owner = 'away', now, jump, speed, playing, reducedMotion, highlight, onHighlight, onSelect }: Props) {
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
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (phase !== 'ready' || !scene) return
    scene.clock = now
    scene.minuteOfDay = SKY_PREVIEW ?? DAY_START + now
    scene.speed = speed
    scene.paused = !playing
    scene.reducedMotion = reducedMotion
    scene.update(snap, !visible || lastJump.current !== jump)
    lastJump.current = jump
  }, [phase, snap, now, speed, jump, playing, reducedMotion, visible])

  useEffect(() => {
    const scene = sceneRef.current
    if (phase !== 'ready' || !scene) return
    if (visible) scene.app.start()
    else scene.app.stop()
  }, [phase, visible])

  useEffect(() => {
    if (phase === 'ready') sceneRef.current?.showOwner(preview?.action ?? owner)
  }, [preview, owner, phase])

  const compact = scale < 0.92
  const prop = highlight && deskPropBounds(highlight)
  const alerts = attentionRoles(snap).slice(0, 2)
  const pick = (e: React.MouseEvent<HTMLDivElement>): RoleId | null => {
    const scene = sceneRef.current
    if (!scene) return null
    const box = e.currentTarget.getBoundingClientRect()
    return scene.actorAt((e.clientX - box.left) / scale, (e.clientY - box.top) / scale)
  }
  const mainBusy = snap.main.status !== 'idle'

  return (
    <div className="hq-stage">
      {phase !== 'ready' && (
        <p className="absolute text-sub" role="status">
          {phase === 'loading' ? '사옥 불러오는 중…' : '사옥을 불러오지 못했습니다. 새로고침해 주세요.'}
        </p>
      )}
      {alerts.length > 0 && (
        <div className="absolute left-3 right-3 top-2 z-10 flex justify-center gap-1.5">
          {alerts.map((id) => {
            const st = snap.staff[id]
            const meta = STATUS_META[st.status]
            return (
              <button
                key={id}
                type="button"
                className="flex min-w-0 items-center gap-2 whitespace-nowrap rounded border bg-bg px-2 py-1 text-xs font-semibold max-sm:hidden"
                style={{ color: meta.color, borderColor: meta.color }}
                onClick={() => onSelect(id)}
              >
                {STAFF.find((s) => s.id === id)!.title} · {meta.label}
                {preview && st.task && <span className="truncate font-medium text-text">{st.task}</span>}
              </button>
            )
          })}
        </div>
      )}
      <div ref={stageRef} className="hq-viewport">
        <div
          className="hq-map"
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
              const id = pick(e)
              e.currentTarget.style.cursor = id ? 'pointer' : ''
              onHighlight(id)
            }}
            onMouseLeave={() => onHighlight(null)}
          />
          {room && <RoomObjects room={room} scale={scale} />}
          {prop && (
            <span
              aria-hidden="true"
              className="desk-highlight"
              style={{ left: (prop.x - 3) * scale, top: (prop.y - 3) * scale, width: (prop.w + 6) * scale, height: (prop.h + 6) * scale }}
            />
          )}
          <ul className="sr-only">
            {!preview && <li>사장님 · {owner === 'away' ? '부재' : OWNER_ACTIONS[owner]}</li>}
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
            {STAFF.map((s) => {
              const st = snap.staff[s.id]
              const meta = STATUS_META[st.status]
              return (
                <span
                  key={s.id}
                  data-tag={s.id}
                  data-highlight={highlight === s.id}
                  ref={(el) => {
                    tagRefs.current[s.id] = el
                  }}
                  className="staff-tag"
                  style={{
                    borderColor: st.status === 'idle' ? undefined : meta.color,
                    paddingInline: scale < 1.15 ? 2 : undefined,
                  }}
                >
                  <i className="size-1.5 rounded-xs" style={{ background: meta.color }} />
                  {!compact && s.short}
                  {scale >= 1.8 && st.sessions.length > 1 && (
                    <em className="font-medium not-italic text-sub">×{st.sessions.length}</em>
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
    </div>
  )
}
