import type { Link } from '../data/source'
import type { Snapshot, Status } from '../domain/types'

const HQ = 'Larva HQ'

/** 한 직원이 여러 세션을 맡아도 사옥에서 보이는 대표 상태로 한 번만 센다. */
export function tabTitle(staff: Snapshot['staff'], link?: Link): string {
  if (!link) return `데모 · ${HQ}`
  if (link === 'lost') return `연결 끊김 · ${HQ}`
  if (link === 'connecting') return `연결 중 · ${HQ}`

  const members = Object.values(staff)
  const count = (...states: Status[]) => members.filter((s) => states.includes(s.status)).length
  const errors = count('error')
  const waiting = count('waiting')
  if (errors || waiting) {
    const alerts = [errors && `🔴 오류 ${errors}명`, waiting && `🟡 입력 대기 ${waiting}명`]
    return [...alerts.filter(Boolean), HQ].join(' · ')
  }
  const unknown = count('unknown')
  if (unknown) return `상태 미확인 ${unknown}명 · ${HQ}`
  const working = count('working', 'review')
  return working ? `근무 중 ${working}명 · ${HQ}` : HQ
}
