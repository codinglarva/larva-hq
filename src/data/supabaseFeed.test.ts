import { describe, expect, it, vi } from 'vitest'
import { supabaseFeed, toWire, unseen, type EventRow } from './supabaseFeed'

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

it('실시간과 재조회 경로에서 구형 별칭을 가리고 익명 ID만 유지한다', () => {
  for (const project of ['회사프로젝트', 'secret', 'gh1_' + 'a'.repeat(31), '비공개 프로젝트']) {
    expect(toWire({ ...row(1), project }).project).toBe('비공개 프로젝트')
  }
  for (const prefix of ['gh1_', 'gl1_', 'lo1_']) {
    const project = prefix + 'a'.repeat(32)
    expect(toWire({ ...row(1), project }).project).toBe(project)
  }
})

it('서버가 한 번에 한 행만 줘도 누적 집계를 마지막 날짜까지 가져온다', async () => {
  const dates = ['2026-12-29', '2026-12-30']
  const offsets: number[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    const offset = Number(new URL(url).searchParams.get('offset'))
    offsets.push(offset)
    if (offsets.length > dates.length) return Response.json([], { status: 400 })
    return Response.json([{ day: dates[offset], role: 'owner', activity_count: 2, guide_count: 1 }], {
      headers: { 'Content-Range': `${offset}-${offset}/2` },
    })
  })
  try {
    const rows = await supabaseFeed().loadHistory!('2026-12-31')
    expect(offsets).toEqual([0, 1])
    expect(rows.map((r) => r.day)).toEqual(dates)
  } finally {
    vi.unstubAllGlobals()
  }
})
