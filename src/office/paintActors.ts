import { SPRITE_H, SPRITE_W } from '../assets/staff'
import type { Status } from '../domain/types'
import type { Actor } from './actors'
import type { Rect } from './painter'

export const LARVA_W = SPRITE_W + 2
export const LARVA_H = SPRITE_H + 4

/**
 * 애벌레 한 마리를 세로 줄 단위로 그린다. 줄마다 높이를 달리해 꿈틀거림·타이핑·끄덕임을 만든다.
 * idx는 직원 순번으로, 여럿이 같은 박자로 움직이지 않게 한다.
 */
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
  const ph = idx * 1.7
  const still = !a.moving
  let sx = 0
  if (status === 'error' && still) sx = ((t * 12) | 0) % 8 < 3 ? (((t * 12) | 0) % 2 ? 1 : -1) : 0
  for (let c = 0; c < SPRITE_W; c++) {
    let dy = 0
    const head = c >= 20 && c < 33
    const back = c >= 6 && c < 20
    // 걸을 때는 몸통만 느리고 낮게 물결친다. 폭을 키우면 꿈틀거림이 과해 보인다.
    if (a.moving) dy = c < 21 ? Math.round(Math.sin(t * 5 - c * 0.3) * 0.7) : 0
    else if (a.place === 'meeting') dy = head && ((t * 1.2 + idx * 0.9) | 0) % 3 === 0 && ((t * 6) | 0) % 2 ? -1 : 0
    else if (status === 'working') dy = head && ((t * 6 + ph) | 0) % 3 === 0 ? 1 : 0
    else if (status === 'review') dy = head && Math.sin(t * 2 + ph) > 0.5 ? 1 : 0
    else if (status === 'waiting') dy = c >= 33 && ((t * 2 + ph) | 0) % 2 ? -1 : 0
    else if (status === 'done') dy = ((t * 2 + ph) | 0) % 4 === 0 ? -Math.round(Math.abs(Math.sin(t * 9))) : 0
    else if (sleepy) dy = back && Math.sin(t * 1.1) > 0 ? -1 : 0
    else if (status === 'idle') dy = back && Math.sin(t * 1.2 + ph) > 0.6 ? -1 : 0
    ctx.drawImage(img, c, 0, 1, SPRITE_H, c + 1 + sx, 2 + dy, 1, SPRITE_H)
  }
}

type Glyph = 'bell' | 'bang' | 'q' | 'check' | 'mag'
const GLYPH: Record<Glyph, string[]> = {
  bell: ['..#..', '.###.', '.###.', '#####', '..#..'],
  bang: ['..#..', '..#..', '..#..', '.....', '..#..'],
  q: ['.##..', '...#.', '..#..', '.....', '..#..'],
  check: ['.....', '....#', '...#.', '#.#..', '.#...'],
  mag: ['.##..', '#..#.', '#..#.', '.##..', '...##'],
}
const GLYPH_COLOR: Record<Glyph, string> = { bell: '#8A5A12', bang: '#B3312F', q: '#55635B', check: '#2F6B45', mag: '#2A5B78' }

function bubble(R: Rect, x: number, y: number, kind: Glyph | 'dots' | 'talk', t: number, bg: string) {
  R(x + 1, y, 7, 9, '#0A1912'); R(x, y + 1, 9, 7, '#0A1912'); R(x + 1, y + 1, 7, 7, bg)
  R(x + 3, y + 9, 3, 1, '#0A1912'); R(x + 4, y + 10, 1, 1, '#0A1912'); R(x + 4, y + 8, 1, 1, bg)
  if (kind === 'dots') {
    const k = ((t * 4) | 0) % 4
    for (let i = 0; i < 3; i++) if (i < k) R(x + 2 + i * 2, y + 4, 1, 1, '#2F5A40')
  } else if (kind === 'talk') {
    R(x + 2, y + 3, 5, 1, '#605134'); R(x + 2, y + 5, (((t * 3) | 0) % 3) + 2, 1, '#605134')
  } else {
    GLYPH[kind].forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && R(x + 2 + c, y + 2 + r, 1, 1, GLYPH_COLOR[kind])))
  }
}

/** 머리 위 말풍선과 완료 반짝임, 졸음 표시. 걷는 동안에는 그리지 않는다. */
export function paintBubble(R: Rect, a: Actor, status: Status, t: number, idx: number, sleepy: boolean): void {
  if (a.moving) return
  const x = Math.round(a.x)
  const y = Math.round(a.y)
  const bx = x + a.dir * 12 - 4
  const by = y - 37
  if (a.place === 'meeting') {
    if (((t * 0.6 + idx * 1.3) | 0) % 3 === 0) bubble(R, bx, by, 'talk', t, '#F1E6C8')
  } else if (status === 'working') bubble(R, bx, by, 'dots', t, '#F1E6C8')
  else if (status === 'review') bubble(R, bx, by, 'mag', t, '#D9EEF7')
  else if (status === 'done') {
    bubble(R, bx, by, 'check', t, '#F7E6B8')
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.2 + i * 0.33) % 1
      const px = x + a.dir * 8 + [-16, 14, 2][i]
      const py = y - 30 - 10 * k + [2, -2, -8][i]
      if (k < 0.7) { R(px, py, 1, 3, '#F3D38C'); R(px - 1, py + 1, 3, 1, '#F3D38C') }
    }
  } else if (status === 'error') {
    if (((t * 3) | 0) % 4 !== 3) bubble(R, bx, by, 'bang', t, '#F7C6C2')
  } else if (status === 'unknown') bubble(R, bx, by, 'q', t, '#C9D2CC')
  else if (status === 'waiting') bubble(R, bx, by - (((t * 2) | 0) % 2), 'bell', t, '#FFE1B5')
  else if (sleepy) {
    const k = (t * 0.8) % 1
    const zx = x + a.dir * 14
    R(zx, y - 28 - k * 8, 3, 1, '#F1E6C8'); R(zx + 1, y - 27 - k * 8, 1, 1, '#F1E6C8'); R(zx, y - 26 - k * 8, 3, 1, '#F1E6C8')
    const k2 = (t * 0.8 + 0.5) % 1
    const z2 = x + a.dir * 19
    R(z2, y - 31 - k2 * 8, 2, 1, '#F1E6C8aa'); R(z2, y - 30 - k2 * 8, 2, 1, '#F1E6C8aa')
  }
}

const STARS = [[36, 13], [63, 15], [130, 13], [151, 12], [224, 13], [251, 15]]

/** 생활감: 벽시계 바늘, 창밖 별, 서버랙 LED, 커피 김. clock은 데모 시각(분). */
export function paintAmbient(R: Rect, t: number, clock: number): void {
  const m = 9 * 60 + clock
  const ha = (m / 720) * 2 * Math.PI
  const ma = ((m % 60) / 60) * 2 * Math.PI
  for (let i = 1; i <= 4; i++) R(451 + Math.round(Math.sin(ma) * i), 19 - Math.round(Math.cos(ma) * i), 1, 1, '#16251D')
  for (let i = 1; i <= 2; i++) R(451 + Math.round(Math.sin(ha) * i), 19 - Math.round(Math.cos(ha) * i), 1, 1, '#B3312F')
  R(451, 19, 1, 1, '#16251D')
  STARS.forEach(([x, y], i) => (t * 0.5 + i * 0.37) % 1 < 0.5 && R(x, y, 1, 1, '#F4FFE8'))
  for (let i = 0; i < 6; i++) {
    const k = ((t * (1.5 + (i % 3)) + i * 1.3) | 0) % 4
    R(322, 18 + i * 6, 1, 1, k ? '#ADED84' : '#2B4C39')
    R(324, 18 + i * 6, 1, 1, i === 4 && ((t * 2) | 0) % 2 ? '#F3D38C' : '#3F7353')
  }
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.5 + i * 0.5) % 1
    if (k < 0.8) R(284 + i * 2 + (((k * 3) | 0) % 2), 194 - k * 7, 1, 2, k < 0.4 ? '#F1E6C8cc' : '#F1E6C866')
  }
}
