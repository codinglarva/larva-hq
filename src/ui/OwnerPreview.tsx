import { useRef, useState } from 'react'
import { OWNER_SEAT } from '../assets/layout'
import type { OwnerState } from '../data/owner'
import { OWNER_ACTIONS, type OwnerAction } from '../office/paintOwner'

/** 이름표에서 고른 동작은 이 창의 사장실에만 반영한다. */
export function OwnerPreview({ scale, action: current, onPlay }: { scale: number; action: OwnerState; onPlay: (action: OwnerAction) => void }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const label = current === 'away' ? '부재' : OWNER_ACTIONS[current]
  const close = () => {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <div
      className="pointer-events-none absolute inset-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label="사장님 동작 미리보기"
        data-owner={current}
        aria-description={label}
        title={`사장님 · ${label} · 동작 미리보기`}
        onClick={() => setOpen(!open)}
        style={{ left: (OWNER_SEAT.x - 7) * scale, top: (OWNER_SEAT.y - 39) * scale }}
        className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-full cursor-pointer whitespace-nowrap rounded border border-[#49321d] bg-[#ffdc8c] font-bold text-[#352715] shadow-sm hover:bg-[#fff0b4] focus-visible:outline-2 focus-visible:outline-white ${scale < 1 ? 'px-1 py-0.5 text-[10px]' : 'px-2 py-1 text-xs'}`}
      >
        사장님 <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          role="group"
          aria-label="사장님 동작"
          className={`pointer-events-auto absolute bottom-1 z-10 max-h-full w-60 max-w-full overflow-auto rounded-lg border border-line2 bg-bg p-2 text-xs shadow-lg ${scale < 1 ? 'left-1' : 'right-1'}`}
        >
          <div className="mb-1 flex items-center justify-between pl-1 font-semibold text-cream">
            동작 미리보기
            <button type="button" className="size-7 cursor-pointer text-base" aria-label="닫기" onClick={close}>×</button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(Object.keys(OWNER_ACTIONS) as OwnerAction[]).map((action) => (
              <button
                key={action}
                type="button"
                aria-pressed={current === action}
                className="h-9 cursor-pointer whitespace-nowrap rounded border border-line bg-panel hover:border-leaf aria-pressed:border-leaf aria-pressed:text-leaf"
                onClick={() => {
                  onPlay(action)
                  close()
                }}
              >
                {OWNER_ACTIONS[action]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-sub">근무일지에는 기록되지 않아요.</p>
        </div>
      )}
    </div>
  )
}
