import type { RoleId } from '../assets/staff'
import type { Snapshot } from '../domain/types'
import type { Actor } from './actors'
import type { Rect } from './painter'

const INK = '#141b2b'
const CREAM = '#fff3c3'

/** 잔을 들고 한 모금 마신 다음 다시 내려놓는다. */
export function sip(t: number) {
  const beat = t % 5.2
  return Math.max(0, Math.min(1, (beat - 0.9) / 0.55, (3.2 - beat) / 0.55))
}

export function paintMug(R: Rect, x: number, y: number, t: number) {
  R(x + 5, y, 5, 5, INK)
  R(x + 7, y + 1, 2, 3, CREAM)
  R(x, y, 8, 6, INK)
  R(x + 1, y + 6, 6, 1, INK)
  R(x + 1, y, 6, 6, CREAM)
  R(x + 1, y + 4, 6, 1, '#e48e4f')
  R(x + 2, y, 4, 1, '#623924')
  for (let i = 0; i < 2; i++) {
    const phase = (t * 0.74 + 0.5 * i) % 1
    R(x + 2 + i * 3 + Math.round(Math.sin(phase * 6)), y - 3 - Math.floor(phase * 7), 1, 2,
      phase < 0.6 ? '#fff0c6c0' : '#fff0c685')
  }
}

function chat(R: Rect, a: Actor, t: number, heart: boolean) {
  const x = a.x + a.dir * 16
  const y = a.y - 43 + Math.round(Math.sin(t * 4) * 0.6)
  R(x - 9, y, 18, 14, INK)
  R(x - 11, y + 2, 22, 10, INK)
  R(x - 10, y + 1, 20, 12, INK)
  R(x - 8, y + 1, 16, 12, CREAM)
  R(x - 10, y + 3, 20, 8, CREAM)
  R(x - 9, y + 2, 18, 10, CREAM)
  for (let i = 0; i < 4; i++) {
    R(x - 3 + i, y + 13 + i, 7 - i * 2, 1, INK)
    if (i < 3) R(x - 2 + i, y + 13 + i, 5 - i * 2, 1, CREAM)
  }
  if (heart) {
    const red = '#da555b'
    R(x - 3, y + 4, 3, 1, red)
    R(x + 1, y + 4, 3, 1, red)
    R(x - 3, y + 5, 7, 2, red)
    for (let i = 0; i < 3; i++) R(x - 2 + i, y + 7 + i, 5 - i * 2, 1, red)
    R(x - 2, y + 5, 1, 1, '#fff5cf')
  } else {
    const beat = Math.floor(t * 4) % 4
    for (let i = 0; i < 3; i++) R(x - 5 + i * 4, y + (beat === i ? 4 : 6), 2, 2, '#71462f')
  }
}

/** 마주 보는 두 직원이 모두 휴게실에 도착한 뒤에만 대화한다. */
export function paintBreak(R: Rect, actors: Record<RoleId, Actor>, staff: Snapshot['staff'], t: number) {
  const seated = (id: RoleId) => staff[id].status === 'idle' && actors[id].place === 'lounge' && !actors[id].moving
  if (seated('analyst')) {
    const { x, y } = actors.analyst
    const lift = sip(t)
    paintMug(R, x + 20 - Math.round(lift * 6), y - 6 - Math.round(lift * 4), t)
  }
  if (!seated('designer')) return
  const partner = seated('architect') ? actors.architect : seated('analyst') ? actors.analyst : null
  if (!partner) return
  if (t % 5.2 < 3.2) chat(R, actors.designer, t, false)
  else chat(R, partner, t, true)
}
