import { describe, expect, it } from 'vitest'
import { OWNER_WINDOW, WINDOW_XS, WINDOW_Y, daylight, paintRain } from './daylight'
import type { Rect } from './painter'

describe('daylight', () => {
  it('낮에는 해가, 밤에는 달이 뜬다', () => {
    expect(daylight(9 * 60).sun).not.toBeNull()
    expect(daylight(9 * 60).moon).toBeNull()
    expect(daylight(22 * 60).sun).toBeNull()
    expect(daylight(22 * 60).moon).not.toBeNull()
  })

  it('해는 오전 내내 오른쪽으로 가며 높아진다', () => {
    const a = daylight(9 * 60).sun!
    const b = daylight(11 * 60 + 12).sun!
    expect(b.x).toBeGreaterThan(a.x)
    expect(b.up).toBeGreaterThan(a.up)
  })

  it('실내 조명은 한낮에 가장 약하고 밤에 가장 세다', () => {
    expect(daylight(12 * 60).lamp).toBeLessThan(daylight(9 * 60).lamp)
    expect(daylight(9 * 60).lamp).toBeLessThan(daylight(18 * 60).lamp)
    expect(daylight(23 * 60).lamp).toBe(1)
    expect(daylight(12 * 60).stars).toBe(0)
  })

  it('밤에만 빗줄기가 움직이고 네 창문 밖으로는 새지 않는다', () => {
    const rain = (t: number, minute = 22 * 60) => {
      const pixels: Parameters<Rect>[] = []
      paintRain((...r) => pixels.push(r), t, daylight(minute).stars)
      return pixels
    }
    expect(rain(1, 12 * 60)).toEqual([])
    expect(rain(0)).toEqual(rain(0))
    expect(rain(1)).not.toEqual(rain(0))
    const panes = [...WINDOW_XS.map((x) => ({ x, w: 44 })), OWNER_WINDOW]
    for (const t of [0, 0.1, 1.3, 200.7]) {
      const drops = rain(t)
      expect(drops.every(([x, y, w, h]) => y >= WINDOW_Y && y + h <= WINDOW_Y + 26 &&
        panes.some((p) => x >= p.x && x + w <= p.x + p.w))).toBe(true)
      for (const p of panes) expect(drops.some(([x, , w]) => x >= p.x && x < p.x + p.w && w === 1)).toBe(true)
    }
  })

  it('자정을 넘어도 값이 이어진다', () => {
    expect(daylight(24 * 60)).toEqual(daylight(0))
    expect(daylight(-60)).toEqual(daylight(23 * 60))
    for (let m = 0; m < 1440; m += 7) expect(daylight(m).sky[0]).toMatch(/^#[0-9a-f]{6}$/)
  })
})
