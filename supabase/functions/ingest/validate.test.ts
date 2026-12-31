import { describe, expect, it } from 'vitest'
import { checkEvent, sameKey } from './validate'

const good = { session: 'a3f1c29b7d504e68', role: 'implementer', status: 'working', project: 'larva-hq' }
const bad = (patch: Record<string, unknown>) => checkEvent({ ...good, ...patch }).ok

describe('수집 기록 검사', () => {
  it('올바른 기록을 받는다', () => {
    expect(checkEvent(good)).toEqual({ ok: true, event: good })
    expect(checkEvent({ ...good, project: '비공개 프로젝트' }).ok).toBe(true)
  })

  it('사장님은 프로젝트 없이 익명 턴과 허용한 상태만 받는다', () => {
    const owner = { role: 'owner', session: 'f'.repeat(32), project: null, status: 'working' }
    for (const status of ['working', 'guide', 'done']) {
      const event = { ...owner, status }
      expect(checkEvent(event)).toEqual({ ok: true, event })
    }
    for (const patch of [
      { status: 'review' }, { status: ['working'] }, { project: 'priv' }, { project: undefined },
      { session: 'b'.repeat(16) }, { session: 'g'.repeat(32) }, { prompt: 'sensitive' }, { turn_id: 'raw' },
    ]) expect(checkEvent({ ...owner, ...patch }).ok).toBe(false)
    expect(bad({ status: 'guide' })).toBe(false)
  })

  it('프로젝트가 없으면 null로 넣는다', () => {
    const { project: _p, ...rest } = good
    expect(checkEvent(rest)).toEqual({ ok: true, event: { ...rest, project: null } })
  })

  it('허용 목록 밖 역할·상태를 거부한다', () => {
    expect(bad({ role: 'main' })).toBe(false)
    expect(bad({ role: null })).toBe(false)
    expect(bad({ status: 'unknown' })).toBe(false)
    expect(bad({ status: 'sleeping' })).toBe(false)
  })

  it('경로 모양의 값을 거부한다', () => {
    expect(bad({ project: '/home/me/secret' })).toBe(false)
    expect(bad({ project: 'C:\\work' })).toBe(false)
    expect(bad({ project: 'a/b' })).toBe(false)
    expect(bad({ session: '/tmp/x' })).toBe(false)
    expect(bad({ session: '6f1c2a34-9d1e-4a55-8f0b-1b2c3d4e5f60' })).toBe(false)
  })

  it('긴 별칭과 정해지지 않은 필드를 거부한다', () => {
    expect(bad({ project: 'x'.repeat(41) })).toBe(false)
    expect(bad({ project: '' })).toBe(false)
    expect(bad({ task: '프롬프트 첫 줄' })).toBe(false)
    expect(bad({ at: 0 })).toBe(false)
    expect(bad({ '': 1 })).toBe(false)
    expect(checkEvent([good]).ok).toBe(false)
    expect(checkEvent('x').ok).toBe(false)
  })
})

describe('수집 키 비교', () => {
  it('같을 때만 통과한다', () => {
    expect(sameKey('k-123', 'k-123')).toBe(true)
    expect(sameKey('k-124', 'k-123')).toBe(false)
    expect(sameKey('k-1234', 'k-123')).toBe(false)
    expect(sameKey('k', 'k-123')).toBe(false)
    expect(sameKey(null, 'k-123')).toBe(false)
    expect(sameKey('', '')).toBe(false)
    expect(sameKey('k-123', undefined)).toBe(false)
  })
})
