import { STATUS_META } from '../assets/palette'
import type { Status } from '../domain/types'

/** 상태를 색 점과 글자로 함께 보여준다. 색만으로 구분하지 않는다. */
export function StatusLabel({ status }: { status: Status }) {
  const meta = STATUS_META[status]
  return (
    <span className="inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-xs font-semibold" style={{ color: meta.color }}>
      <i className="size-[7px] rounded-xs bg-current" />
      {meta.label}
    </span>
  )
}
