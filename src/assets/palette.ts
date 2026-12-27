import type { Status } from '../domain/types'

/** 상태 표시 규칙. 색은 index.css의 토큰과 같은 값이다. */
export const STATUS_META: Record<Status, { label: string; color: string }> = {
  idle: { label: '대기', color: '#9DB3A4' },
  working: { label: '작업', color: '#ADED84' },
  review: { label: '검토', color: '#9BDCF6' },
  waiting: { label: '입력 대기', color: '#FFB86B' },
  done: { label: '완료', color: '#F3D38C' },
  error: { label: '오류', color: '#F28C89' },
  unknown: { label: '상태 미확인', color: '#93A39A' },
}
