/** 논리 픽셀 단위 사각형 하나를 칠한다. 사옥의 모든 그림은 이 함수로만 그린다. */
export type Rect = (x: number, y: number, w: number, h: number, color: string) => void

export interface Painted {
  canvas: HTMLCanvasElement
  R: Rect
  clear: () => void
}

/** (ox, oy)를 원점으로 삼는 작은 캔버스와 painter를 만든다. */
export function createPainted(w: number, h: number, ox = 0, oy = 0): Painted {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다')
  const R: Rect = (x, y, rw, rh, color) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.floor(x) - ox, Math.floor(y) - oy, rw, rh)
  }
  return { canvas, R, clear: () => ctx.clearRect(0, 0, w, h) }
}

/** 조명용 원형 번짐 */
export function createGlow(radius: number, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = radius * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다')
  const g = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius)
  g.addColorStop(0, color)
  g.addColorStop(1, '#00000000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, radius * 2, radius * 2)
  return canvas
}
