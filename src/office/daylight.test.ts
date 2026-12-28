import { describe, expect, it } from 'vitest'
import { daylight } from './daylight'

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

  it('자정을 넘어도 값이 이어진다', () => {
    expect(daylight(24 * 60)).toEqual(daylight(0))
    expect(daylight(-60)).toEqual(daylight(23 * 60))
    for (let m = 0; m < 1440; m += 7) expect(daylight(m).sky[0]).toMatch(/^#[0-9a-f]{6}$/)
  })
})
