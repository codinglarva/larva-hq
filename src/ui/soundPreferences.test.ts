import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultMix, loadMix, saveMix } from './soundPreferences'

const enabled = { track: 1, music: true, effects: true, musicVolume: 24, effectsVolume: 100 }

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
})
afterEach(() => { vi.unstubAllGlobals() })

it('처음에는 꺼져 있고 마지막 곡과 두 음량을 껐다 켜도 기억한다', () => {
  expect(loadMix()).toEqual({ track: 0, music: false, effects: false, musicVolume: 42, effectsVolume: 75 })
  saveMix(enabled)
  expect(loadMix()).toEqual(enabled)
  const muted = { ...enabled, music: false, effects: false }
  saveMix(muted)
  expect(loadMix()).toEqual(muted)
})

it('음량 0인 채널만 끄고 0을 보존한다', () => {
  saveMix({ ...enabled, effectsVolume: 0 })
  expect(loadMix()).toEqual({ ...enabled, effects: false, effectsVolume: 0 })
})

it.each(['{', 'null', ...[
  { track: -1 }, { track: 2 }, { track: 0.5 }, { music: 'false' }, { effects: 1 },
  { musicVolume: -1 }, { effectsVolume: 101 }, { effectsVolume: '75' },
].map((invalid) => JSON.stringify({ ...enabled, ...invalid }))])('잘못된 저장값이면 음소거로 시작한다 (%s)', (raw) => {
  localStorage.setItem('larva-hq:sound:v1', raw)
  expect(loadMix()).toEqual(defaultMix)
})

it('저장소 읽기와 쓰기가 차단되어도 오류를 전파하지 않는다', () => {
  const denied = () => { throw new Error('denied') }
  vi.stubGlobal('localStorage', { getItem: denied, setItem: denied })
  expect(loadMix()).toEqual(defaultMix)
  expect(() => saveMix(enabled)).not.toThrow()
})
