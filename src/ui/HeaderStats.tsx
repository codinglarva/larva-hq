import { STATUS_META } from '../assets/palette'
import type { HeaderStats as Stats } from '../domain/types'

function Stat({ color, value, label, short, title }: { color: string; value: number; label: string; short: string; title: string }) {
  return (
    <div className="flex items-baseline gap-1.5 whitespace-nowrap" title={title}>
      <i className="size-[7px] self-center rounded-xs" style={{ background: color }} />
      <dt className="order-2 text-xs text-sub">
        <span className="hidden lg:inline">{label}</span>
        <span className="lg:hidden">{short}</span>
      </dt>
      <dd className="order-1 text-base font-bold tabular-nums">{value}</dd>
    </div>
  )
}

/** 상단 통계. "확인 필요"는 해당 직원이 있을 때만 보인다. */
export function HeaderStats({ stats }: { stats: Stats }) {
  return (
    <dl className="flex items-center gap-4">
      <Stat color={STATUS_META.working.color} value={stats.working} label="일하는 직원" short="작업" title="작업·검토 중인 직원" />
      <Stat color={STATUS_META.idle.color} value={stats.idle} label="대기 중" short="대기" title="대기·완료 상태인 직원" />
      {stats.attention > 0 && (
        <Stat color={STATUS_META.error.color} value={stats.attention} label="확인 필요" short="확인" title="오류·입력 대기·상태 미확인 직원" />
      )}
      <Stat color="var(--color-wood)" value={stats.activeProjects} label="진행 프로젝트" short="프로젝트" title="시작했고 완료 전인 프로젝트" />
    </dl>
  )
}
