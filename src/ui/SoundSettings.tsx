import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { cueAllowed, statusCue, type Cue, type SoundFrame } from '../domain/sound'
import { Icon } from './Icon'
import { OfficeAudio, TRACKS, type Mixer } from './officeAudio'
import { ProjectCover } from './ProjectCover'
import { Radio } from './Radio'
import { defaultMix, loadMix, saveMix } from './soundPreferences'
import './sound.css'

const channels = [
  { key: 'music', title: '배경음', volume: 'musicVolume', icon: 'music' },
  { key: 'effects', title: '효과음', volume: 'effectsVolume', icon: 'volume' },
] as const

const samples = [['keys', '작업'], ['done', '완료'], ['input', '입력'], ['error', '오류']] as const

type SoundProps = SoundFrame & { expanded: boolean; office: boolean; replay?: boolean }

export function SoundSettings({ staff, period, active, expanded, office, replay = false }: SoundProps) {
  const [mix, setMix] = useState(loadMix)
  const [radio, setRadio] = useState(false)
  const [sample, setSample] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const engine = useRef<OfficeAudio | null>(null)
  const previous = useRef<SoundFrame>(undefined)
  const enabled = !replay && (mix.music || mix.effects)

  useEffect(() => {
    const next = { staff, period, active: active && !replay }
    const cue = statusCue(previous.current, next)
    previous.current = next
    if (cue) engine.current?.cue(cue)
  }, [staff, period, active, replay])

  // 다시보기 진입 시 재생·로딩 중인 소리를 정리하고 복귀 시에만 기존 설정을 복원한다.
  const restore = useEffectEvent(() => apply(mix))
  useEffect(() => {
    if (replay) {
      setWaiting(false)
      setRadio(false)
      setSample('')
      return
    }
    restore()
    return () => {
      engine.current?.dispose()
      engine.current = null
    }
  }, [replay])

  useEffect(() => {
    if (!waiting || !enabled) return
    const resume = () => engine.current?.resume()
    window.addEventListener('click', resume)
    window.addEventListener('keydown', resume)
    return () => {
      window.removeEventListener('click', resume)
      window.removeEventListener('keydown', resume)
    }
  }, [waiting, enabled])

  function change(next: Mixer) {
    saveMix(next)
    setMix(next)
    setError('')
    setSample('')
    apply(next, !mix.effects && next.effects)
  }

  function preview(cue: Cue, label: string) {
    if (!mix.effects) setSample('효과음이 꺼져 있어요.')
    else if (!cueAllowed(cue, mix.focus)) setSample(label + ' 알림은 집중 모드에서 울리지 않아요.')
    else {
      engine.current?.cue(cue, true)
      setSample(label + ' 알림을 재생해요.')
    }
  }

  function apply(next: Mixer, preview = false) {
    if (!engine.current && !next.music && !next.effects) return
    try {
      if (!engine.current) {
        engine.current = new OfficeAudio((channel) => {
          setMix((current) => ({ ...current, [channel]: false }))
          setError((channel === 'music' ? '배경음' : '효과음') + '을 재생하지 못했어요. 다시 켜 주세요.')
        }, setWaiting)
      }
      engine.current.update(next)
      if (preview) engine.current.cue('keys', true)
    } catch {
      setMix({ ...next, music: false, effects: false })
      setError('이 브라우저에서 소리를 켤 수 없어요.')
    }
  }

  const pending = waiting && enabled
  const hint = pending ? '화면을 누르면 소리가 재생돼요.' : sample || '상태를 눌러 소리를 비교해 보세요.'
  const filterHint = !mix.effects ? '효과음이 꺼져 있어요.'
    : mix.focus ? '입력 요청과 오류만 소리로 알려요.' : '직원의 상태가 바뀔 때 한 번만 알려요.'
  if (replay) {
    return (
      <button type="button" disabled className="sound-trigger" data-expanded={expanded} data-office={office}
        aria-label="다시보기 중에는 무음" title="다시보기 중에는 무음이에요.">
        <Icon name="mute" size={21} />
      </button>
    )
  }
  return (
    <>
      <button type="button" className="sound-trigger" data-expanded={expanded} data-office={office}
        popoverTarget="sound-panel" aria-label="소리 설정" title={pending ? hint : '소리 설정'} data-enabled={enabled} data-waiting={pending}>
        <Icon name={enabled ? 'volume' : 'mute'} size={21} />
      </button>
      <section id="sound-panel" popover="auto" aria-label="소리 설정" data-radio={radio}
        onBeforeToggle={(e) => {
          if (e.newState === 'closed') {
            setRadio(false)
            setSample('')
          }
        }}>
        <div className="sound-heading">
          {radio && (
            <button type="button" aria-label="소리 설정으로 돌아가기" onClick={() => setRadio(false)}>
              <Icon name="left" size={19} />
            </button>
          )}
          <h2>{radio ? '외부 음악' : '소리 설정'}</h2>
          {!radio && enabled && (
            <button type="button" className="sound-off" onClick={() => change({ ...mix, music: false, effects: false })}>
              전체 끄기
            </button>
          )}
          <button type="button" aria-label="소리 설정 닫기" popoverTarget="sound-panel" popoverTargetAction="hide">
            <Icon name="close" size={19} />
          </button>
        </div>
        {radio && <Radio stopMusic={() => change({ ...mix, music: false })} />}
        {!radio && channels.map(({ key, title, volume, icon }) => (
          <div className="sound-channel" key={key}>
            <button type="button" role="switch" aria-checked={mix[key]} className="sound-switch"
              onClick={() => change({ ...mix, [key]: !mix[key], [volume]: mix[volume] || defaultMix[volume] })}>
              <Icon name={icon} size={18} />{title}<i aria-hidden="true" />
            </button>
            {key === 'music' && (
              <div className="sound-tracks" role="group" aria-label="배경음 선택">
                {TRACKS.map(({ name, cover }, track) => (
                  <button type="button" key={name} aria-pressed={mix.track === track}
                    onClick={() => change({ ...mix, music: true, track, musicVolume: mix.musicVolume || defaultMix.musicVolume })}>
                    <ProjectCover id={cover} />
                    <span>{name}</span>
                    {mix.track === track && <i><Icon name="check" size={14} /></i>}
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
            {key === 'music' ? (
              <button type="button" className="sound-radio" onClick={() => setRadio(true)}>
                외부 음악 <span>YouTube · YouTube Music</span><Icon name="right" size={16} />
              </button>
            ) : (
              <>
                <div className="sound-choice" role="group" aria-label="알림 범위">
                  <button type="button" aria-pressed={!mix.focus} onClick={() => change({ ...mix, focus: false })}>모든 알림</button>
                  <button type="button" aria-pressed={mix.focus} onClick={() => change({ ...mix, focus: true })}>집중 모드</button>
                </div>
                <p>{filterHint}</p>
              </>
            )}
          </div>
        ))}
        {!radio && (
          <div className="sound-channel">
            <h3>알림 들어보기</h3>
            <div className="sound-choice">
              {samples.map(([cue, label]) => (
                <button key={cue} type="button" onClick={() => preview(cue, label)}>{label}</button>
              ))}
            </div>
            <p role="status">{error || hint}</p>
          </div>
        )}
      </section>
    </>
  )
}
