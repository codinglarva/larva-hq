import { useCallback, useEffect, useRef, useState } from 'react'

export const SPEEDS = [1, 2, 4] as const
/** 1배속에서 실제 1초에 흐르는 데모 시간(분) */
const MINUTES_PER_SECOND = 1.1

export interface Playback {
  /** 현재 데모 시각(분, 정수) */
  now: number
  playing: boolean
  speed: number
  /** 시각을 건너뛸 때마다 바뀐다. 장면은 이때 걷지 않고 바로 배치한다. */
  jump: number
  toggle: () => void
  cycleSpeed: () => void
  seek: (t: number) => void
}

/** 데모 시각을 흘려보내는 재생기. 끝에 닿으면 처음으로 돌아간다. */
export function usePlayback(end: number, start: number, autoplay: boolean): Playback {
  const exact = useRef(start)
  const [now, setNow] = useState(Math.floor(start))
  const [playing, setPlaying] = useState(autoplay)
  const [speed, setSpeed] = useState<number>(1)
  const [jump, setJump] = useState(0)

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let prev = performance.now()
    const loop = (ts: number) => {
      const dt = Math.min(0.1, (ts - prev) / 1000)
      prev = ts
      exact.current += dt * speed * MINUTES_PER_SECOND
      // 마지막 1분도 다른 분과 같은 길이로 보여준 뒤 되감는다
      if (exact.current >= end + 1) {
        exact.current = 0
        setJump((j) => j + 1)
      }
      setNow(Math.floor(exact.current))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, end])

  const seek = useCallback(
    (t: number) => {
      exact.current = Math.min(Math.max(t, 0), end)
      setNow(Math.floor(exact.current))
      setJump((j) => j + 1)
    },
    [end],
  )
  const toggle = useCallback(() => setPlaying((p) => !p), [])
  const cycleSpeed = useCallback(() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s as 1) + 1) % SPEEDS.length]), [])

  return { now, playing, speed, jump, toggle, cycleSpeed, seek }
}
