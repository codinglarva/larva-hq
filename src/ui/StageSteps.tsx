import { STAGES, type Stage } from '../domain/types'

/** 작업 단계 여섯 칸. 지난 단계와 현재 단계를 구분해 칠한다. stage가 null이면 아직 시작 전이다. */
export function StageSteps({ stage }: { stage: Stage | null }) {
  const at = stage ? STAGES.indexOf(stage) : -1
  return (
    <ol className="flex gap-1" aria-label={`작업 단계: ${stage ?? '시작 전'}`}>
      {STAGES.map((name, i) => (
        <li
          key={name}
          className={`flex-1 rounded-xs py-0.5 text-center text-[11px] ${
            i === at ? 'bg-leaf font-semibold text-bg' : i < at ? 'bg-line2 text-text' : 'bg-panel2 text-dim'
          }`}
        >
          {name}
        </li>
      ))}
    </ol>
  )
}
