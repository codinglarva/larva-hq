import type { Link, LiveFeed, WireEvent } from './source'

type Step = { at: number } & ({ link: Link } | { event: Omit<WireEvent, 'at'> })

/** 연 뒤 지난 초마다 일어날 일. 실제 세션 기록이 아니다. */
const SCRIPT: Step[] = [
  { at: 0.5, link: 'open' },
  { at: 1, event: { session: 'o1', role: 'owner', status: 'working', project: null } },
  { at: 2, event: { session: 'm1', role: 'implementer', status: 'working', project: 'larva-hq' } },
  { at: 5, event: { session: 'm2', role: 'verifier', status: 'review', project: 'larva-hq' } },
  { at: 8, event: { session: 'o1', role: 'owner', status: 'done', project: null } },
  { at: 9, event: { session: 'm1', role: 'implementer', status: 'waiting', project: 'larva-hq' } },
  { at: 12, event: { session: 'o2', role: 'owner', status: 'guide', project: null } },
  { at: 14, event: { session: 'm1', role: 'implementer', status: 'working', project: 'larva-hq' } },
  { at: 18, event: { session: 'm3', role: 'verifier', status: 'review', project: '비공개 프로젝트' } },
  { at: 21, event: { session: 'o2', role: 'owner', status: 'done', project: null } },
  { at: 22, link: 'lost' },
  { at: 28, link: 'open' },
  { at: 30, event: { session: 'm1', role: 'implementer', status: 'done', project: 'larva-hq' } },
  { at: 34, event: { session: 'm2', role: 'verifier', status: 'done', project: 'larva-hq' } },
]

export interface MockControl {
  push(event: Omit<WireEvent, 'at'> & { at?: number }): void
  link(state: Link): void
}

/**
 * 서버 없이 실시간 화면을 확인하는 모의 통로. ?live=mock 은 위 각본을 흘리고,
 * ?live=manual 은 아무것도 보내지 않아 window.larvaMock 으로 직접 넣을 수 있다.
 */
export function mockFeed(scripted: boolean): LiveFeed {
  return {
    subscribe(on) {
      const timers = (scripted ? SCRIPT : [{ at: 0.5, link: 'open' as Link }]).map((s) =>
        setTimeout(() => ('link' in s ? on.link(s.link) : on.events([{ ...s.event, at: Date.now() }])), s.at * 1000),
      )
      const control: MockControl = {
        push: (e) => on.events([{ ...e, at: e.at ?? Date.now() }]),
        link: on.link,
      }
      ;(window as unknown as { larvaMock?: MockControl }).larvaMock = control
      return () => timers.forEach(clearTimeout)
    },
  }
}
