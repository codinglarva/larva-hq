import { useRef, useState } from 'react'
import { OWNER_ACTIONS, type OwnerAction } from '../office/paintOwner'

/** 데모 재생 막대에서만 사장님 동작을 바꿀 수 있다. */
export function OwnerPreview({ current, onPlay }: { current: OwnerAction; onPlay: (action: OwnerAction) => void }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const label = OWNER_ACTIONS[current]
  const close = () => {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <div
      className="relative"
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
        className="h-8 whitespace-nowrap rounded border border-line2 bg-panel2 px-2 text-sm hover:border-leaf"
      >
        사장님 <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          role="group"
          aria-label="사장님 동작"
          className="absolute right-0 bottom-full z-30 mb-2 w-60 rounded-lg border border-line2 bg-bg p-2 text-xs shadow-lg"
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
