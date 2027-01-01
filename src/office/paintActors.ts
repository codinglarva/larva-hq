import { SPRITE_H, SPRITE_W, STAFF } from '../assets/staff'
import type { Status } from '../domain/types'
import type { Actor } from './actors'
import { workFrame } from './deskWork'
import { sip } from './paintBreak'
import type { Rect } from './painter'

export const LARVA_W = SPRITE_W + 2
export const LARVA_H = SPRITE_H + 4

// 여섯 직원의 스프라이트 모두 19열부터는 머리와 모자가 함께 움직인다.
const HEAD = 19
const localTime = (t: number, idx: number) => t + idx * 0.46
const listening = (time: number) => time % 3 < 0.5
const speaking = (time: number) => time % 5 < 1.6

/** 한 프레임에 같은 높이로 움직이는 몸마디를 묶어 그린다. */
export function paintLarva(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  a: Actor,
  status: Status,
  t: number,
  idx: number,
  sleepy: boolean,
): void {
  ctx.clearRect(0, 0, LARVA_W, LARVA_H)
  const time = localTime(t, idx)
  function band(start: number, end: number, dy: number, dx = 0) {
    ctx.drawImage(img, start, 0, end - start, SPRITE_H, start + 1 + dx, 2 + dy, end - start, SPRITE_H)
  }

  if (a.moving) {
    // 뒷마디가 먼저 들리고 앞마디가 따라온다. 얼굴과 모자는 수평을 유지한다.
    const lift = (phase: number) => Math.sin(time * 6 - phase) > 0.3 ? -1 : 0
    band(0, 8, lift(0))
    band(8, 13, lift(1.2))
    band(13, HEAD, lift(2.4))
    band(HEAD, SPRITE_W, 0)
    return
  }

  const id = STAFF[idx].id
  // QA와 리뷰어의 훅은 작업을 시작하면 두 직원을 검수대로 보낸다.
  const inspecting = status === 'review' && (id === 'verifier' || id === 'reviewer')
  let head = 0
  let back = 0
  let tail = 0
  let shift = 0
  if (a.place === 'meeting') {
    if (speaking(time) && Math.sin(time * 9) > 0.5) head = -1
  } else if (status === 'working' || inspecting) {
    const pose = workFrame(id, t)
    head = pose.head
    back = pose.back ?? 0
    tail = pose.tail ?? 0
    shift = pose.shift ?? 0
  } else if (status === 'review') {
    if (Math.sin(time * 2) > 0.5) head = 1
  } else if (status === 'waiting') {
    if (listening(time)) head = -1
  } else if (status === 'done') {
    band(0, SPRITE_W, time % 2.5 < 0.23 ? -1 : 0)
    return
  } else if (status === 'error') {
    const beat = Math.floor(time * 12) % 24
    band(0, SPRITE_W, 0, beat === 0 ? -1 : beat === 1 ? 1 : 0)
    return
  } else if (status === 'idle') {
    const breath = Math.sin(time * (sleepy ? 1.1 : 1.6))
    if (breath > 0.3) back = -1
    if (sleepy && breath < -0.7) head = 1
    if (id === 'analyst' && a.place === 'lounge' && sip(t) > 0.8) head = -1
  }

  band(0, 8, tail, shift)
  band(8, HEAD, back, shift)
  band(HEAD, SPRITE_W, head, shift)
}

type Glyph = Exclude<Status, 'idle'> | 'talk'

/** 색을 구분하지 않아도 읽히도록 각 상태에 다른 9×9 기호를 쓴다. */
const GLYPHS: Record<Glyph, { fill: string; ink: string; rows: string[] }> = {
  working: { fill: '#C1F49A', ink: '#214324', rows: [
    '.....###.', '....##.##', '...##..##', '..##.###.', '.##..##..', '##..##...', '#.###....', '###......', '.........',
  ] },
  review: { fill: '#A3DFFF', ink: '#153F59', rows: [
    '..###....', '.#...#...', '#.....#..', '#.....#..', '#.....#..', '.#...##..', '..######.', '......###', '.......##',
  ] },
  waiting: { fill: '#FFDA83', ink: '#60320C', rows: [
    '..#####..', '.#######.', '.##...##.', '.....###.', '...####..', '...##....', '.........', '...##....', '...##....',
  ] },
  error: { fill: '#FFABA2', ink: '#6B191E', rows: [
    '...###...', '...###...', '...###...', '...###...', '...###...', '....#....', '.........', '...###...', '...###...',
  ] },
  done: { fill: '#98F5D7', ink: '#104A3B', rows: [
    '.........', '.......##', '......###', '.....###.', '##..###..', '######...', '.####....', '..##.....', '.........',
  ] },
  unknown: { fill: '#D1D9D6', ink: '#364C45', rows: [
    '##.####..', '.##...###', '#.##....#', '...##....', '..#.##...', '...#.##..', '......##.', '....#..##', '.........',
  ] },
  talk: { fill: '#F1E6C8', ink: '#605134', rows: [
    '.........', '.........', '#########', '#########', '.........', '######...', '######...', '.........', '.........',
  ] },
}

/** 책상에서는 머리 위, 좌석 간격이 좁은 검수대와 회의석에서는 앞쪽에 표시한다. */
const ABOVE = { dx: 13, dy: -45 }
const BESIDE = { dx: 29, dy: -28 }

export function bubbleOffset(a: Actor) {
  return !a.moving && (a.place === 'review' || a.place === 'meeting') ? BESIDE : ABOVE
}

export const BUBBLE_RADIUS = 8

function bubble(R: Rect, x: number, y: number, kind: Glyph, age: number) {
  const { fill, ink, rows } = GLYPHS[kind]
  const edge = '#101F19'
  if (age < 0.46) y -= Math.round(4 * Math.sin(age / 0.46 * Math.PI))
  R(x - 7, y + 2, 15, 16, '#1A100D66')
  R(x - 6, y, 13, 16, edge)
  R(x - 7, y + 1, 15, 14, edge)
  R(x - BUBBLE_RADIUS, y + 2, 17, 12, edge)
  R(x - 6, y + 1, 13, 14, fill)
  R(x - 7, y + 2, 15, 12, fill)
  R(x - 5, y + 1, 11, 1, '#FFFFFFA8')
  for (let i = 0; i < 4; i++) {
    R(x - 4 + i, y + 15 + i, 9 - i * 2, 1, edge)
    R(x - 3 + i, y + 15 + i, 7 - i * 2, 1, fill)
  }
  R(x, y + 19, 1, 1, edge)
  for (let r = 0; r < rows.length; r++)
    for (let c = 0; c < rows[r].length; c++)
      if (rows[r][c] === '#') R(x + c - 4, y + 3 + r, 1, 1, ink)

  if (age < (kind === 'done' ? 1.25 : 0.57)) {
    const spread = Math.round(3 * Math.min(1, age * 2))
    for (const [px, py] of [[x - 11 - spread, y + 2 - spread], [x + 11 + spread, y + 5 - spread * 2], [x + 12, y + 11 + spread]]) {
      R(px - 1, py, 3, 1, '#FFF6B6')
      R(px, py - 1, 1, 3, '#FFF6B6')
    }
  }
}

/** 상태가 바뀐 순간에만 뛰어오르고, 입력 대기·오류를 포함한 기호는 계속 보인다. */
export function paintBubble(R: Rect, a: Actor, status: Status, t: number, idx: number, sleepy: boolean, age = Infinity): void {
  const x = Math.round(a.x)
  const y = Math.round(a.y)
  if (status !== 'idle') {
    const { dx, dy } = bubbleOffset(a)
    const talking = !a.moving && a.place === 'meeting' && status === 'working' && speaking(localTime(t, idx))
    bubble(R, x + a.dir * dx, y + dy, talking ? 'talk' : status, age)
  } else if (sleepy) {
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.5 + i * 0.5) % 1
      const zx = x + a.dir * (11 + Math.round(k * 8))
      const zy = y - 26 - Math.round(k * 15)
      const color = k < 0.7 ? '#fff6d9' : '#fff6d999'
      for (const [dx, dy, w] of [[0, 0, 4], [2, 1, 1], [1, 2, 1], [0, 3, 4]]) {
        R(zx + dx, zy + dy + 1, w, 1, '#27314d99')
        R(zx + dx, zy + dy, w, 1, color)
      }
    }
  }
}

/** 생활감: 벽시계 바늘, 서버랙 LED. clock은 09:00부터 지난 분. */
export function paintAmbient(R: Rect, t: number, clock: number): void {
  const m = 9 * 60 + clock
  const ha = (m / 720) * 2 * Math.PI
  const ma = ((m % 60) / 60) * 2 * Math.PI
  for (const [x, y] of [[451, 19], [613, 21], [610, 153]]) {
    for (let i = 1; i <= 4; i++) R(x + Math.round(Math.sin(ma) * i), y - Math.round(Math.cos(ma) * i), 1, 1, '#16251D')
    for (let i = 1; i <= 2; i++) R(x + Math.round(Math.sin(ha) * i), y - Math.round(Math.cos(ha) * i), 1, 1, '#B3312F')
    R(x, y, 1, 1, '#16251D')
  }
  for (let i = 0; i < 6; i++) {
    const k = ((t * (1.5 + (i % 3)) + i * 1.3) | 0) % 4
    R(322, 18 + i * 6, 1, 1, k ? '#ADED84' : '#2B4C39')
    R(324, 18 + i * 6, 1, 1, i === 4 && ((t * 2) | 0) % 2 ? '#F3D38C' : '#3F7353')
  }
}
