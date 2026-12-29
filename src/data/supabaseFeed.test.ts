import { describe, expect, it } from 'vitest'
import { toWire, unseen, type EventRow } from './supabaseFeed'

const row = (id: number): EventRow => ({ id, at: '2026-12-29T01:23:05.178+00:00', session: 'a'.repeat(16), role: 'implementer', status: 'working', project: null })

describe('supabaseFeed', () => {
  it('DB 시각을 epoch ms로 바꾼다', () => {
    expect(toWire(row(1))).toEqual({ at: Date.UTC(2026, 11, 29, 1, 23, 5, 178), session: 'a'.repeat(16), role: 'implementer', status: 'working', project: null })
  })

  it('다시 읽은 기록과 Realtime으로 온 기록이 겹쳐도 한 번만 넘긴다', () => {
    const seen = new Set<number>()
    expect(unseen(seen, [row(1), row(2)]).map((r) => r.id)).toEqual([1, 2])
    expect(unseen(seen, [row(2)])).toEqual([])
    expect(unseen(seen, [row(1), row(2), row(3), row(3)]).map((r) => r.id)).toEqual([3])
  })
})
