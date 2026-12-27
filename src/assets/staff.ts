import analyst from './sprites/analyst.svg'
import architect from './sprites/architect.svg'
import designer from './sprites/designer.svg'
import implementer from './sprites/implementer.svg'
import reviewer from './sprites/reviewer.svg'
import verifier from './sprites/verifier.svg'

export const ROLE_IDS = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer'] as const
export type RoleId = (typeof ROLE_IDS)[number]

export interface Staff {
  id: RoleId
  no: string
  title: string
  short: string
  /** 역할 고유색 (이름표, 방석, 칸막이) */
  accent: string
  dark: string
  sprite: string
}

/** 스프라이트 원본 크기 (studio-roster-v6.svg 기준) */
export const SPRITE_W = 48
export const SPRITE_H = 26

export const STAFF: Staff[] = [
  { id: 'analyst', no: '01', title: '요구사항 분석 사원', short: '분석', accent: '#F3D38C', dark: '#605134', sprite: analyst },
  { id: 'architect', no: '02', title: '시스템 설계 리드', short: '설계', accent: '#9BDCF6', dark: '#35576A', sprite: architect },
  { id: 'designer', no: '03', title: 'UX 디자인 주임', short: 'UX', accent: '#D7B9F5', dark: '#5F4C72', sprite: designer },
  { id: 'implementer', no: '04', title: '개발 선임', short: '개발', accent: '#A2E4C5', dark: '#355E50', sprite: implementer },
  { id: 'verifier', no: '05', title: 'QA 선임', short: 'QA', accent: '#F2B89F', dark: '#704F43', sprite: verifier },
  { id: 'reviewer', no: '06', title: '코드 품질 책임자', short: '리뷰', accent: '#A9C4F5', dark: '#384C72', sprite: reviewer },
]
