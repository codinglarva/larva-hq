import type { Rect } from '../office/painter'

export const COVER_W = 192
export const COVER_H = 76

/** 하늘 다섯 색, 먼 산부터 가까운 숲까지 다섯 색. */
const palettes = [
  '553d78 a25478 ec7765 ffa669 ffd888 b85861 87445e 532d50 321f39 1f1829',
  '102043 204585 3175a6 53a9c1 a2dfcb 3c7da0 315276 20355c 14203d 0b1427',
  '134653 1f777b 57b6a3 a3d68f f7dc88 57a184 2d776d 225057 133b40 0d2229',
  '311f5a 653e8a 9963aa da84ae fbb892 8f5d9c 633f80 432e60 2e1e49 19152d',
  '1f406a 597ab2 91b8d1 ffbf9f ffe8af 8381a8 605887 3c4165 212a4d 101928',
  '5b3741 a74749 d96b43 f8a554 ffe188 b85c3c 884239 522e34 392334 201923',
].map((row) => row.split(' '))
const gleam = 'fff2bd'
const gold = 'ffbd69'
const hot = 'ff8e41'
const moon = 'fff9d6'

/** 표시 이름이나 목록 순서가 바뀌어도 같은 ID는 같은 풍경을 만든다. */
export function paintLandscape(id: string, paint: Rect) {
  let seed = 1
  for (const c of id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0
  const rand = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed * limit) / 0x100000000)
  }
  // 익명 ID의 앞 네 자리는 색을 정한다. 데모나 옛 별칭은 ID 전체로 색을 고른다.
  const prefix = /^(?:gh|gl|lo)\d+_([0-9a-f]{4})/i.exec(id)
  const palette = palettes[(prefix ? parseInt(prefix[1], 16) : seed) % palettes.length]
  const box = (x: number, y: number, w: number, h: number, color: number | string) =>
    paint(Math.floor(x), Math.floor(y), w, h, '#' + (typeof color === 'number' ? palette[color] : color))

  const moonX = rand(2) ? 45 + rand(17) : 124 + rand(24)
  const moonY = 17 + rand(6)
  const radius = 6 + rand(6)

  function sky() {
    for (let i = 0; i < 5; i++) box(0, i * 8, COVER_W, 9, i)
    for (let i = 0; i < 130; i++) {
      const y = rand(36)
      box(rand(COVER_W), y, 2 + rand(19), 1, Math.min(4, Math.floor(y / 8) + rand(2)))
    }
    for (let i = 0; i < 60; i++) {
      const x = rand(COVER_W), y = rand(20)
      if (i % 10 === 0) {
        box(x - 1, y, 3, 1, 3)
        box(x, y - 1, 1, 3, 3)
      }
      box(x, y, 1, 1, i % 3 ? 4 : moon)
    }
    for (const r of [radius + 2, radius]) {
      for (let y = -r; y <= r; y++) {
        const width = Math.round(Math.sqrt(r * r - y * y))
        box(moonX - width, moonY + y, width * 2 + 1, 1, r === radius ? moon : 4)
      }
    }
    for (let i = 0; i < 10; i++) {
      const x = rand(190) - 9, y = rand(19) + 9
      if (Math.abs(moonX - x - 10) < radius + 7) continue
      for (let j = 0; j < 6; j++) box(x + rand(16), y - rand(3), 4 + rand(10), 1 + rand(2), 3)
      box(x - 5, y + 1, 30 + rand(11), 1, 4)
    }
  }

  function tree(x: number, y: number, height: number, trunk: number, light: number) {
    box(x, y - height, 1, height, trunk)
    for (let j = 2; j < height - 2; j++) {
      const w = Math.floor(j * 0.22 * (j % 5 === 0 ? 0.64 : 1))
      box(x - w, y - height + j, 2 * w + 1, 1, trunk)
      if (rand(4)) box(x + (x < moonX ? w : -w), y - height + j, 1 + rand(2), 1, light)
    }
  }

  function hills() {
    for (let i = 0; i < 3; i++) {
      const phase = rand(12), scale = 15 + rand(18)
      let offset = 0
      for (let x = 0; x < COVER_W; x++) {
        offset = Math.max(-2, Math.min(2, offset + rand(3) - 1))
        const ridge = Math.abs(Math.sin(x / scale + phase)) * 9 + Math.sin(x / 7 + phase) * 3
        const y = 24 + 8 * i + ridge + offset + (Math.abs(x - moonX) < 16 ? 3 : 0)
        box(x, y, 1, 54 - Math.floor(y), 5 + i)
        if (i === 0 && y < 26) box(x, y, 1, rand(4), 4)
        if (i === 2 && rand(3) === 0) box(x, y - rand(5), 1, 6, 7)
      }
    }
    for (let i = 0; i < 66; i++) {
      const x = rand(COVER_W)
      tree(x, 55, Math.floor(5 + Math.abs(moonX - x) * 0.065) + rand(10), 8, 7)
    }
  }

  function lake() {
    box(0, 53, COVER_W, COVER_H - 53, 6)
    for (let i = 0; i < 18; i++) {
      const color = i < 3 ? 5 : i < 7 ? 6 : 7
      box(0, 54 + i, COVER_W, 1, color)
      for (let k = 0; k < 10; k++) box(rand(COVER_W), 54 + i, 1 + rand(14), 1, color + (rand(2) ? -1 : 1))
      for (let k = 0; k < 4; k++) box(moonX - 9 - rand(i) + rand(21 + i), 54 + i, 1 + rand(11), 1, rand(4) ? 4 : gleam)
    }
  }

  function cabin(x: number) {
    box(x - 14, 39, 30, 13, 9)
    for (let i = 0; i < 5; i++) box(x - 13, 41 + i * 2, 28, 1, 7)
    box(x + 6, 29, 4, 12, 9)
    box(x + 5, 28, 6, 2, 8)
    for (let i = 0; i < 5; i++) box(x + 7 + rand(4) + i, 26 - i * 2, 3 + rand(3), 1, 4)
    for (let i = 0; i < 10; i++) {
      box(x - 10 - i, 31 + i, 20 + i * 2, 1, i === 0 ? 4 : i === 1 ? 5 : i === 9 ? 9 : 8)
      if (i > 2) box(x + 7 + i, 31 + i, 1, 1, 6)
    }
    for (const dx of [-11, -5, 8]) {
      box(x + dx - 1, 42, 6, 7, 9)
      box(x + dx, 43, 4, 5, gold)
      box(x + dx, 43, 4, 2, gleam)
      box(x + dx, 45, 4, 1, hot)
      box(x + dx, 47, 4, 1, hot)
    }
    box(x + 1, 42, 6, 10, 9)
    box(x + 2, 43, 4, 8, hot)
    box(x + 2, 43, 4, 4, gleam)
    box(x + 2, 48, 1, 1, 9)
    box(x - 16, 52, 33, 1, 6)
  }

  function tent(x: number) {
    for (let i = 0; i < 16; i++) {
      box(x - 6 - i, 36 + i, 17 + i * 2, 1, 9)
      box(x - 6, 36 + i, 16 + i, 1, i < 9 ? gold : hot)
      box(x - 6 - i, 36 + i, 2 * i, 1, 4)
      if (i > 3) box(x - 8 - Math.floor(i / 2), 36 + i, i - 2, 1, 8)
    }
    box(x - 12, 50, 7, 1, gold)
    box(x - 10, 46, 3, 4, hot)
    box(x - 9, 45, 1, 5, gleam)
    box(x - 7, 34, 2, 4, 9)
    box(x + 8, 34, 2, 4, 9)
  }

  function shore() {
    const right = moonX < COVER_W / 2
    const x = right ? 123 + rand(17) : 54 + rand(16)
    const start = right ? x - 29 : 0
    const end = right ? COVER_W : x + 29
    box(start, 51, end - start, 4, 8)
    box(start - 4, 55, end - start + 9, 2, 9)
    for (let i = 0; i < 19; i++) box(start + rand(end - start), 57 + rand(8), rand(19), 1, 8)
    for (let i = -15; i <= 15; i += 3) if (rand(2)) box(x + i, 58 + rand(5), 3, 1, gold)
    for (const i of [-26, -20, 17, 21, 25]) tree(x + i, 52, 10 + rand(23), 9, 7)
    if (rand(2)) cabin(x)
    else tent(x)
  }

  function foreground() {
    for (const dir of [-1, 1]) {
      const edge = dir === 1 ? 0 : COVER_W - 1
      for (let i = 0; i < 8; i++) tree(edge + dir * rand(24), 68, rand(35) + 23, 9, 8)
      for (let x = 0; x < 80; x++) {
        const y = 52 + Math.floor(Math.sqrt(x) * 2.7) + rand(5)
        box(edge + dir * x, y, 1, COVER_H - y, 9)
        if (rand(3) === 0) box(edge + dir * x, y, 1, 2, 6)
      }
    }
    for (let i = 0; i < 47; i++) {
      const x = rand(COVER_W), y = 72 + rand(6)
      box(x, y, 3 + rand(6), 3, 9)
      box(x, y - 1, 3, 1, 8)
      if (!rand(3)) box(x, y - 3 - rand(4), 1, 1, 4)
    }
  }

  sky()
  hills()
  lake()
  shore()
  foreground()
}
