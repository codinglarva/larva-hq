import { expect, it } from 'vitest'
import { SPOTS } from '../assets/layout'
import { STAFF } from '../assets/staff'
import { deskPropBounds, paintDeskProp } from './deskProps'
import { paintDesk } from './paintFurniture'
import type { Rect } from './painter'

/** 캔버스 없이도 마지막으로 칠한 픽셀을 비교한다. */
function pixels(draw: (R: Rect) => void) {
  const result = new Map<string, string>()
  draw((x, y, w, h, color) => {
    for (let row = 0; row < h; row++)
      for (let col = 0; col < w; col++)
        result.set(`${Math.floor(x) + col},${Math.floor(y) + row}`, color)
  })
  return result
}

it.each(STAFF)('$title 소품은 자리를 비워도 자기 책상의 같은 위치에 남는다', (staff) => {
  const { id } = staff
  const { x, y } = SPOTS[id].desk
  const bounds = deskPropBounds(id)
  const prop = pixels((R) => paintDeskProp(R, id, x + 13, y))
  expect(prop.size).toBeGreaterThan(0)
  const occupied = pixels((R) => paintDesk(R, staff, x + 13, y, 'working', false, 0))
  const empty = pixels((R) => paintDesk(R, staff, x + 13, y, 'idle', true, 3))
  for (const [point, color] of prop) {
    expect(occupied.get(point)).toBe(color)
    expect(empty.get(point)).toBe(color)
    if (color.length === 9) continue // 반투명 그림자는 강조 영역을 벗어날 수 있다.
    const [px, py] = point.split(',').map(Number)
    expect(px >= bounds.x && px < bounds.x + bounds.w).toBe(true)
    expect(py >= bounds.y && py < bounds.y + bounds.h).toBe(true)
  }
})
