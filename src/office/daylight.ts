import type { Rect } from './painter'

/** 하루 중 한 시각의 하늘과 실내 빛 */
export interface Daylight {
  /** 하늘 위·가운데·지평선 색 */
  sky: [string, string, string]
  /** 먼 건물 윤곽 색 */
  city: string
  cloud: string
  /** 실내 전체에 곱하는 색. 밝을수록 흰색에 가깝다. */
  ambient: string
  /** 실내 조명 세기 0~1 */
  lamp: number
  /** 별 밝기 0~1 */
  stars: number
  /** 창으로 드는 빛 색과 세기 0~1 */
  beam: string
  beamAlpha: number
  /** 해 높이 0~1. 떠 있지 않으면 null */
  sun: { x: number; up: number } | null
  moon: { x: number; up: number } | null
}

type Key = [hour: number, top: string, mid: string, low: string, city: string, cloud: string, ambient: string, lamp: number, stars: number, beam: string, beamAlpha: number]

/* 시각별 기준값. 사이 시각은 이웃한 두 줄을 섞는다. */
const KEYS: Key[] = [
  [0, '#0B1026', '#141B3A', '#1E2748', '#070B18', '#2A3458', '#8490B0', 1, 1, '#9DB4FF', 0.1],
  [5, '#0E1430', '#1B2248', '#2A2F58', '#090D1C', '#343C62', '#8A94B2', 1, 0.8, '#9DB4FF', 0.08],
  [6.2, '#2B3A67', '#7A5C82', '#F0A070', '#2A2740', '#E8A68C', '#B4A6AC', 0.85, 0.15, '#FFB37A', 0.18],
  [7.5, '#5E9BD1', '#A9CDE6', '#F8DDB0', '#5B7186', '#FFF1DC', '#DCD2C0', 0.5, 0, '#FFD9A0', 0.34],
  [9, '#4F9FE0', '#8CC6F0', '#D8EEF6', '#7090A8', '#FFFFFF', '#EAE4D6', 0.32, 0, '#FFE9BE', 0.36],
  [12, '#3E93E0', '#7CC0F2', '#CFEBFA', '#7C9CB4', '#FFFFFF', '#F6F4EE', 0.12, 0, '#FFF8E4', 0.3],
  [16, '#4A90D0', '#8EC2E8', '#E6E2C8', '#6F8CA0', '#FFF6E6', '#EFE5D2', 0.28, 0, '#FFE2AC', 0.34],
  [17.8, '#3E5E94', '#C98E6A', '#F2B272', '#3A3550', '#F4B48C', '#D8BCA4', 0.7, 0, '#FF9E5C', 0.3],
  [19, '#1E2A55', '#4A3F6E', '#8A5A6A', '#15162A', '#5A4A70', '#A6A2B8', 1, 0.5, '#B0A0D0', 0.08],
  [20.5, '#0B1026', '#141B3A', '#1E2748', '#070B18', '#2A3458', '#8490B0', 1, 1, '#9DB4FF', 0.1],
  [24, '#0B1026', '#141B3A', '#1E2748', '#070B18', '#2A3458', '#8490B0', 1, 1, '#9DB4FF', 0.1],
]

const SUNRISE = 6
const SUNSET = 18.5

function mix(a: string, b: string, k: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  const c = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0')
  return `#${c(1)}${c(3)}${c(5)}`
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** minute은 자정부터 센 분. 하루를 넘으면 다시 돈다. */
export function daylight(minute: number): Daylight {
  const h = (((minute / 60) % 24) + 24) % 24
  const i = KEYS.findIndex((k) => k[0] > h) - 1
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const k = (h - a[0]) / (b[0] - a[0])
  const day = (h - SUNRISE) / (SUNSET - SUNRISE)
  const night = ((h - SUNSET + 24) % 24) / (24 - SUNSET + SUNRISE)
  const arc = (p: number) => ({ x: p, up: Math.sin(p * Math.PI) })
  return {
    sky: [mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k)],
    city: mix(a[4], b[4], k),
    cloud: mix(a[5], b[5], k),
    ambient: mix(a[6], b[6], k),
    lamp: lerp(a[7], b[7], k),
    stars: lerp(a[8], b[8], k),
    beam: mix(a[9], b[9], k),
    beamAlpha: lerp(a[10], b[10], k),
    sun: day >= 0 && day <= 1 ? arc(day) : null,
    moon: day >= 0 && day <= 1 ? null : arc(night),
  }
}

/** 창 세 개의 왼쪽 x. 유리는 44×26이고 창밖 풍경은 셋을 이어 붙인 한 장면이다. */
export const WINDOW_XS = [30, 124, 218]
export const WINDOW_Y = 10
export const OWNER_WINDOW = { x: 524, w: 72 }
const GLASS_W = 44
const GLASS_H = 26
const PAN_W = GLASS_W * WINDOW_XS.length

// 창마다 같은 전경에서 보이는 구간과 화면 위치를 지정한다.
const PANES = [
  ...WINDOW_XS.map((x, i) => ({ x, w: GLASS_W, offset: i * GLASS_W })),
  { ...OWNER_WINDOW, offset: 0 },
]

/* 먼 건물 윤곽: [x, 폭, 높이] */
const CITY = [[0, 9, 5], [9, 6, 9], [15, 10, 4], [25, 5, 7], [30, 12, 3], [42, 7, 8], [49, 8, 5], [57, 5, 10], [62, 11, 4], [73, 6, 7], [79, 9, 3], [88, 7, 9], [95, 10, 5], [105, 6, 7], [111, 9, 4], [120, 12, 6]]
const STARS = [[6, 3], [17, 7], [29, 2], [38, 9], [51, 4], [60, 8], [71, 2], [83, 6], [94, 3], [103, 9], [115, 5], [126, 2]]
const CLOUDS = [[0, 4, 9], [47, 8, 7], [88, 3, 11], [120, 10, 6]]

/** 창틀 안에서만 보이는 빗줄기와 유리 표면을 느리게 흐르는 물방울. */
export function paintRain(R: Rect, t: number, strength: number) {
  if (strength <= 0) return
  const tint = (color: string, opacity: number) => color + Math.round(strength * opacity).toString(16).padStart(2, '0')
  const haze = tint('#5481d6', 60)
  const streak = tint('#a5cbff', 51)
  const drop = tint('#a3c9ff', 154)
  const glint = tint('#d5edff', 221)
  const splash = tint('#caeeff', 144)
  const sill = tint('#76c5f3', 187)
  for (const { x, w } of PANES) {
    const rain: Rect = (px, py, width, height, color) => {
      const left = Math.max(0, px)
      const top = Math.max(0, py)
      const right = Math.min(w, px + width)
      const bottom = Math.min(GLASS_H, py + height)
      if (right > left && bottom > top) R(x + left, WINDOW_Y + top, right - left, bottom - top, color)
    }
    rain(0, 0, w, GLASS_H, haze)
    for (let i = 0; i < 38 * w / GLASS_W; i++) {
      const y = Math.floor((i * 17.43 + t * (24 + i % 3 * 10)) % 34) - 6
      const px = Math.floor((i * 13.7 + 3 + x) % w - y * 0.13)
      rain(px + 1, y, 1, 2, streak)
      rain(px, y + 2, 1, 2, i % 3 ? drop : glint)
      if (y >= 24 && i % 3 === 0) {
        rain(px - 1, 24, 3, 1, splash)
        rain(px - 2, 23, 1, 1, drop)
      }
    }
    for (let i = 0; i < 7; i++) {
      const y = 1 + Math.floor((i * 13.8 + ((t * 0.55 + i) % 3) ** 2 * 1.8) % 23)
      const px = Math.floor((i * 7.13 + 5) % w)
      rain(px, y, 1, 2, glint)
      rain(px - 1, y + 1, 1, 2, streak)
    }
    rain(0, GLASS_H - 1, w, 1, sill)
  }
}

/**
 * 창밖 풍경을 그린다. minute은 자정부터 센 분, t는 흐르는 시간(초).
 * 해와 달은 시각에 따라 왼쪽 창에서 오른쪽 창으로 건너간다.
 */
export function paintSky(R: Rect, minute: number, t: number): void {
  const d = daylight(minute)
  const P = (px: number, py: number, w: number, h: number, color: string) => {
    const y0 = Math.max(py, 0)
    const y1 = Math.min(py + h, GLASS_H)
    for (const pane of PANES) {
      const x0 = Math.max(px, pane.offset)
      const x1 = Math.min(px + w, pane.offset + pane.w)
      if (x1 > x0 && y1 > y0) R(pane.x + x0 - pane.offset, WINDOW_Y + y0, x1 - x0, y1 - y0, color)
    }
  }

  const BANDS = 8
  for (let i = 0; i < BANDS; i++) {
    const k = i / (BANDS - 1)
    const color = k < 0.5 ? mix(d.sky[0], d.sky[1], k * 2) : mix(d.sky[1], d.sky[2], k * 2 - 1)
    const y = Math.round((i * GLASS_H) / BANDS)
    P(0, y, PAN_W, Math.round(((i + 1) * GLASS_H) / BANDS) - y, color)
  }

  if (d.stars > 0.05) {
    STARS.forEach(([x, y], i) => {
      if ((t * 0.5 + i * 0.37) % 1 < 0.35) return
      P(x, y, 1, 1, mix(d.sky[0], i % 3 ? '#F4FFE8' : '#CFE3EE', d.stars))
    })
  }

  const body = d.sun ?? d.moon
  if (body) {
    const x = Math.round(4 + body.x * (PAN_W - 8))
    const y = Math.round(GLASS_H - 4 - body.up * (GLASS_H - 8))
    if (d.sun) {
      const low = 1 - body.up
      const core = mix('#FFF6C8', '#FF9A4E', low * low)
      P(x - 3, y - 1, 7, 3, mix(d.sky[1], core, 0.35))
      P(x - 1, y - 3, 3, 7, mix(d.sky[1], core, 0.35))
      P(x - 2, y - 2, 5, 5, mix(d.sky[1], core, 0.6))
      P(x - 1, y - 1, 3, 3, core)
    } else {
      P(x - 1, y - 2, 3, 5, '#E8ECD8')
      P(x - 2, y - 1, 5, 3, '#E8ECD8')
      P(x, y - 2, 3, 3, mix('#E8ECD8', d.sky[0], 0.8))
    }
  }

  for (const [x0, speed, y] of CLOUDS) {
    const x = Math.floor((x0 + minute * 0.12 + t * speed * 0.05) % (PAN_W + 14)) - 12
    P(x, y, 11, 2, d.cloud)
    P(x + 2, y - 1, 6, 1, d.cloud)
    P(x + 1, y + 2, 8, 1, mix(d.cloud, d.sky[1], 0.5))
  }

  const lit = d.lamp > 0.6
  CITY.forEach(([x, w, h], i) => {
    P(x, GLASS_H - h, w, h, d.city)
    P(x, GLASS_H - h, w, 1, mix(d.city, d.sky[2], 0.35))
    if (!lit) return
    for (let j = 0; j < h - 2; j += 2)
      for (let c = 1; c < w - 1; c += 2) {
        const seed = (i * 7 + j * 5 + c * 3) % 11
        if (seed < 4 && !(seed === 0 && Math.floor(t * 0.2 + i) % 5 === 0)) P(x + c, GLASS_H - h + 2 + j, 1, 1, seed % 2 ? '#F3D38C' : '#FFE9B0')
      }
  })

  paintRain(R, t, d.stars)
  for (const wx of WINDOW_XS) {
    R(wx + 21, WINDOW_Y, 2, GLASS_H, '#0E1C15')
    R(wx, WINDOW_Y + 12, GLASS_W, 1, '#0E1C15')
  }

  // 사장실은 가로로 긴 창에 세로 창살 두 개를 둔다.
  R(OWNER_WINDOW.x, WINDOW_Y + 12, OWNER_WINDOW.w, 1, '#0E1C15')
  for (const dx of [23, 48]) R(OWNER_WINDOW.x + dx, WINDOW_Y, 2, GLASS_H, '#10251D')
}
