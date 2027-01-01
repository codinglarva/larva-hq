import { TRACKS, type Mixer } from './officeAudio'

const key = 'larva-hq:sound:v1'
export const defaultMix: Mixer = { track: 0, music: false, effects: false, focus: false, musicVolume: 42, effectsVolume: 75 }

function isVolume(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}

export function loadMix(): Mixer {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { ...defaultMix }
    const { track, music, effects, focus, musicVolume, effectsVolume } = JSON.parse(raw)
    if (Number.isInteger(track) && track >= 0 && track < TRACKS.length &&
      typeof music === 'boolean' && typeof effects === 'boolean' &&
      isVolume(musicVolume) && isVolume(effectsVolume)) {
      // 이전 버전의 같은 키에는 집중 모드 항목이 없다.
      return { track, music: music && musicVolume > 0, effects: effects && effectsVolume > 0, focus: focus === true, musicVolume, effectsVolume }
    }
  } catch {
    // 저장소가 차단됐거나 값이 손상되면 음소거로 시작한다.
  }
  return { ...defaultMix }
}

export function saveMix(mix: Mixer): void {
  try {
    localStorage.setItem(key, JSON.stringify(mix))
  } catch {
    // 저장할 수 없어도 현재 화면의 소리 설정은 그대로 쓴다.
  }
}
