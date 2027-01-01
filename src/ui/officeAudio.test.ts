import { afterEach, expect, it, vi } from 'vitest'
import { OfficeAudio } from './officeAudio'
import { defaultMix } from './soundPreferences'

afterEach(() => { vi.unstubAllGlobals() })

it('집중 모드는 내려받던 작업음과 일반 미리듣기를 막고 배경음은 끊지 않는다', async () => {
  const start = vi.fn()
  const stop = vi.fn()
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: () => new ArrayBuffer(0) }))
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    createGain() { return { gain: { setTargetAtTime() {} }, connect() {} } }
    createBufferSource() { return { start, stop, connect() {} } }
    decodeAudioData() { return {} }
    close() {}
  })

  const audio = new OfficeAudio(vi.fn(), vi.fn())
  const mix = { ...defaultMix, music: true, effects: true }
  audio.update(mix)
  audio.cue('keys')
  audio.update({ ...mix, focus: true })
  audio.cue('done', true)
  audio.cue('retry')
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(stop).not.toHaveBeenCalled()

  audio.cue('input')
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2))
  expect(stop).not.toHaveBeenCalled()
  audio.update({ ...mix, focus: true, music: false })
  expect(stop).toHaveBeenCalledTimes(1)
  audio.cue('error', true)
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(3))
  audio.dispose()
})
