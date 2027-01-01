import { OFFICE_H, OFFICE_W, OWNER_SEAT, SPOTS } from '../assets/layout'
import type { RoleId } from '../assets/staff'
import { OWNER_WINDOW, WINDOW_XS } from './daylight'
import type { Painted, Rect } from './painter'

const AMBER = '#ffae3d'

function pendant(R: Rect, x: number, y: number, cord: number) {
  R(x - 1, y - cord, 2, cord, '#242534bd')
  R(x - 2, y - 5, 4, 4, '#805339')
  R(x - 4, y - 3, 8, 3, '#e9b56f')
  R(x - 6, y - 1, 12, 3, '#9f6c3f')
  R(x - 6, y + 1, 12, 2, '#ffcd76')
  R(x - 4, y + 2, 8, 2, '#fff3c3')
}

/** 사무실에 사람이 드나들 때만 다시 그리는 야간 색조와 조명. */
export function paintNight(
  tone: Painted, lights: Painted, desks: RoleId[], meeting: boolean, review: boolean,
) {
  const base = tone.canvas.getContext('2d')!
  const glow = lights.canvas.getContext('2d')!
  tone.R(0, 0, OFFICE_W, OFFICE_H, '#4c5984')
  lights.clear()
  // 색조는 배경과 곱해지고 전구의 빛은 화면 위에서 번진다.
  function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, strength: number) {
    ctx.save()
    ctx.globalAlpha = strength
    ctx.translate(x, y)
    ctx.scale(w, h)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, color)
    if (ctx === base) gradient.addColorStop(0.36, color + 'dd')
    else gradient.addColorStop(0.5, color + '40')
    gradient.addColorStop(1, color + '00')
    ctx.fillStyle = gradient
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const shade = (x: number, y: number, w: number, h: number, color: string) =>
    ellipse(base, x, y, w, h, color, 1)
  const halo = (x: number, y: number, w: number, h: number, strength: number, color = AMBER) =>
    ellipse(glow, x, y, w, h, color, strength)

  shade(398, 125, 113, 130, meeting ? '#ffe8bc' : '#3b486b')
  if (meeting) halo(394, 135, 88, 93, 0.29)
  shade(396, 296, 110, 92, review ? '#ffdf9f' : '#727fa2')
  if (review) {
    halo(390, 260, 49, 55, 0.41)
    halo(405, 318, 58, 48, 0.17)
  }

  for (const id of desks) {
    const { x, y } = SPOTS[id].desk
    shade(x + 32, y - 17, 94, 71, y < 150 ? '#ffe9cc' : '#ffdd9b')
    halo(x + 24, y - 44, 41, 40, 0.49)
    halo(x + 45, y - 20, 32, 32, 0.27, '#61ffee')
  }

  // 휴게실, 카페, 사장실의 낮은 등은 자리가 비어도 남겨 둔다.
  shade(26, 258, 99, 90, '#ffddad')
  shade(120, 285, 128, 95, '#ffd899')
  shade(246, 274, 104, 114, '#ffdfa6')
  shade(170, 327, 61, 55, '#bcc6dc')
  shade(614, 266, 82, 96, '#dfb78c')
  shade(OWNER_SEAT.x - 24, OWNER_SEAT.y - 13, 107, 73, '#ffefd1')
  halo(105, 252, 89, 61, 0.36)
  halo(106, 231, 32, 30, 0.46)
  halo(265, 227, 46, 39, 0.52)
  halo(257, 275, 81, 100, 0.29)
  halo(21, 230, 48, 51, 0.58)
  halo(608, 235, 47, 52, 0.52)
  halo(540, 141, 51, 36, 0.29)
  halo(610, 154, 18, 27, 0.39)

  for (const x of [...WINDOW_XS.map((x) => x + 22), OWNER_WINDOW.x + OWNER_WINDOW.w / 2]) {
    halo(x, 27, x > 500 ? 71 : 44, 48, 0.29, '#558cff')
    halo(x, 48, 54, 69, 0.24, '#4da5ff')
  }
}

/** 전등갓과 그 주변에 떠다니는 먼지. 불을 끈 좌석에는 나타나지 않는다. */
export function paintNightDetails({ R, canvas }: Painted, desks: RoleId[], t: number, strength: number) {
  if (strength <= 0) return
  const ctx = canvas.getContext('2d')!
  ctx.save()
  ctx.globalAlpha = strength
  function dust(x: number, y: number) {
    for (let i = 0; i < 5; i++) {
      const phase = ((i + x) * 0.371 + t * 0.22) % 1
      R(x + Math.floor(Math.sin(t * 0.6 + i + x) * 21), y + 17 - Math.floor(phase * 37), 1, 1,
        phase < 0.2 || phase > 0.8 ? '#fed68844' : '#ffeaa199')
    }
  }
  for (const id of desks) {
    const { x, y } = SPOTS[id].desk
    pendant(R, x + 24, y - 51, y < 150 ? 31 : 23)
    dust(x + 30, y - 30)
  }
  pendant(R, 265, 225, 25)
  pendant(R, 106, 230, 23)
  dust(257, 257)
  dust(534, 125)
  dust(594, 243)
  dust(40, 243)
  ctx.restore()
}
