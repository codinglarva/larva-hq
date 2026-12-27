import type { Project } from '../domain/types'

/** 데모 전용. 이름은 기존 레포에서 빌렸고 내용은 가상이다. */
export const DEMO_PROJECTS: Project[] = [
  { id: 'larva-hq', name: 'Larva HQ', desc: '픽셀 사옥 관제 화면 UI' },
  { id: 'selective-translate', name: 'selective-translate', desc: '말풍선 크기 조절 버그 수정' },
  { id: 'apt-flow', name: 'apt-flow', desc: '실제 지수 데이터 연결 검증' },
]
