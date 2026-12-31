import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { statusCue, type SoundFrame } from '../domain/sound'
import { Icon } from './Icon'
import { OfficeAudio, TRACKS, type Mixer } from './officeAudio'
import { ProjectCover } from './ProjectCover'
import './sound.css'

const initial: Mixer = { track: 0, music: false, effects: false, musicVolume: 42, effectsVolume: 75 }
const channels = [
  { key: 'music', title: '배경음', volume: 'musicVolume', icon: 'music' },
  { key: 'effects', title: '효과음', volume: 'effectsVolume', icon: 'volume' },
] as const

export function SoundSettings({ staff, period, active, expanded, office }: SoundFrame & { expanded: boolean; office: boolean }) {
  const [mix, setMix] = useState(initial)
  const [error, setError] = useState('')
  const engine = useRef<OfficeAudio | null>(null)
  const previous = useRef<SoundFrame>(undefined)
  const enabled = mix.music || mix.effects

  useEffect(() => {
    const next = { staff, period, active }
    const cue = statusCue(previous.current, next)
    previous.current = next
    if (cue) engine.current?.cue(cue)
  }, [staff, period, active])

  useEffect(() => () => engine.current?.dispose(), [])

  function change(next: Mixer) {
    setError('')
    try {
      if (!engine.current) {
        engine.current = new OfficeAudio((channel) => {
          setMix((current) => ({ ...current, [channel]: false }))
          setError((channel === 'music' ? '배경음' : '효과음') + '을 재생하지 못했어요. 다시 켜 주세요.')
        })
      }
      engine.current.update(next)
      if (!mix.effects && next.effects) engine.current.cue('keys')
      setMix(next)
    } catch {
      setError('이 브라우저에서 소리를 켤 수 없어요.')
    }
  }

  return (
    <>
      <button type="button" className="sound-trigger" data-expanded={expanded} data-office={office}
        popoverTarget="sound-panel" aria-label="소리 설정" title="소리 설정" data-enabled={enabled}>
        <Icon name={enabled ? 'volume' : 'mute'} size={21} />
      </button>
      <section id="sound-panel" popover="auto" aria-label="소리 설정">
        <div className="sound-heading">
          <h2>소리 설정</h2>
          {enabled && (
            <button type="button" className="sound-off" onClick={() => change({ ...mix, music: false, effects: false })}>
              전체 끄기
            </button>
          )}
          <button type="button" aria-label="소리 설정 닫기" popoverTarget="sound-panel" popoverTargetAction="hide">
            <Icon name="close" size={19} />
          </button>
        </div>
        {channels.map(({ key, title, volume, icon }) => (
          <div className="sound-channel" key={key}>
            <button type="button" role="switch" aria-checked={mix[key]} className="sound-switch"
              onClick={() => change({ ...mix, [key]: !mix[key], [volume]: mix[volume] || initial[volume] })}>
              <Icon name={icon} size={18} />{title}<i aria-hidden="true" />
            </button>
            {key === 'music' && (
              <div className="sound-tracks" role="group" aria-label="배경음 선택">
                {TRACKS.map(({ name, cover }, track) => (
                  <button type="button" key={name} aria-pressed={mix.track === track && mix.music}
                    onClick={() => change({ ...mix, music: true, track, musicVolume: mix.musicVolume || initial.musicVolume })}>
                    <ProjectCover id={cover} />
                    <span>{name}</span>
                    {mix.track === track && mix.music && <i><Icon name="check" size={14} /></i>}
                  </button>
                ))}
              </div>
            )}
            <label className="sound-level">
              <input type="range" min="0" max="100" value={mix[volume]} aria-label={title + ' 음량'}
                style={{ '--level': mix[volume] + '%' } as CSSProperties}
                onChange={(e) => {
                  const value = Number(e.target.value)
                  change({ ...mix, [volume]: value, [key]: value > 0 })
                }} />
              <span>{mix[volume]}%</span>
            </label>
          </div>
        ))}
        <p role="status">{error || '효과음은 직원의 상태가 바뀔 때 한 번만 울려요.'}</p>
      </section>
    </>
  )
}
