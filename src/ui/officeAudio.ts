import afternoon from '../assets/sound/afternoon.mp3'
import focus from '../assets/sound/focus.mp3'
import input from '../assets/sound/input.wav'
import keys from '../assets/sound/keys.wav'
import review from '../assets/sound/review.wav'
import error from '../assets/sound/error.wav'
import retry from '../assets/sound/retry.wav'
import done from '../assets/sound/done.wav'
import { cueAllowed, type Cue } from '../domain/sound'

export const TRACKS = [
  { name: '창가의 오후', url: afternoon, cover: 'lo1_c08464a7f192c071db419ed1ab183ac1' },
  { name: '조용한 집중', url: focus, cover: 'gl1_f12733e4d26a8cf821afde513904f025' },
] as const
const effects: Record<Cue, string> = { input, keys, review, error, retry, done }

export interface Mixer {
  track: number
  music: boolean
  effects: boolean
  focus: boolean
  musicVolume: number
  effectsVolume: number
}

/** 소리가 켜진 경우에만 만든다. 진행 중인 다운로드는 같은 파일끼리 공유한다. */
export class OfficeAudio {
  private context = new AudioContext()
  private music = this.context.createGain()
  private fx = this.context.createGain()
  private buffers = new Map<string, Promise<AudioBuffer>>()
  private track?: AudioBufferSourceNode
  private effect?: AudioBufferSourceNode
  private wanted?: string
  private cueId = 0
  private effectsOn = false
  private focus = false

  constructor(private failed: (channel: 'music' | 'effects') => void, private onWaiting: (waiting: boolean) => void) {
    this.music.gain.value = 0
    this.fx.gain.value = 0
    this.music.connect(this.context.destination)
    this.fx.connect(this.context.destination)
    this.context.onstatechange = () => this.onWaiting(this.context.state === 'suspended')
  }

  /** 자동 재생이 제한된 브라우저에서는 첫 사용자 입력 중에 다시 호출한다. */
  resume() {
    if (this.context.state !== 'suspended') return
    this.onWaiting(true)
    void this.context.resume().catch(() => {
      if (this.context.state === 'suspended') this.onWaiting(true)
    })
  }

  private buffer(url: string) {
    let pending = this.buffers.get(url)
    if (!pending) {
      pending = fetch(url).then(async (res) => {
        if (!res.ok) throw new Error('오디오 로드 실패')
        return this.context.decodeAudioData(await res.arrayBuffer())
      }).catch((err) => {
        this.buffers.delete(url)
        throw err
      })
      this.buffers.set(url, pending)
    }
    return pending
  }

  private play(buffer: AudioBuffer, output: GainNode, loop: boolean) {
    const src = this.context.createBufferSource()
    src.buffer = buffer
    src.loop = loop
    src.connect(output)
    src.onended = () => src.disconnect()
    src.start()
    return src
  }

  update(settings: Mixer) {
    const { context, music, fx } = this
    if (settings.music || settings.effects) this.resume()
    music.gain.setTargetAtTime(settings.musicVolume / 100, context.currentTime, 0.025)
    fx.gain.setTargetAtTime(settings.effectsVolume / 100, context.currentTime, 0.015)
    this.effectsOn = settings.effects
    // 집중 모드로 바꿀 때 이미 내려받고 있던 효과음도 취소한다.
    if (!settings.effects || (settings.focus && !this.focus)) {
      this.cueId++
      this.effect?.stop()
      this.effect = undefined
    }
    this.focus = settings.focus
    const url = settings.music ? TRACKS[settings.track].url : undefined
    if (url === this.wanted) return
    this.wanted = url
    this.track?.stop()
    this.track = undefined
    if (url) {
      void this.buffer(url).then((buf) => {
        // 곡을 연달아 바꾸거나 껐다 켜는 사이 이전 다운로드가 끝날 수 있다.
        if (this.wanted === url && !this.track) this.track = this.play(buf, music, true)
      }).catch(() => {
        if (this.wanted === url) {
          this.wanted = undefined
          this.failed('music')
        }
      })
    }
  }

  cue(cue: Cue, preview = false) {
    if (!this.effectsOn || !cueAllowed(cue, this.focus)) return
    // 재생 허용을 기다리던 중에 지난 알림을 나중에 몰아서 재생하지 않는다.
    if (document.hidden || (!preview && this.context.state !== 'running')) return
    const id = ++this.cueId
    void this.buffer(effects[cue]).then((buf) => {
      if (this.cueId !== id || document.hidden || (!preview && this.context.state !== 'running')) return
      this.effect?.stop()
      this.effect = this.play(buf, this.fx, false)
    }).catch(() => {
      if (this.cueId === id) {
        this.effectsOn = false
        this.failed('effects')
      }
    })
  }

  dispose() {
    this.context.onstatechange = null
    this.wanted = undefined
    this.cueId++
    void this.context.close()
  }
}
