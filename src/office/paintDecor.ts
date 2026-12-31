import type { Rect } from './painter'

export function plant(R: Rect, x: number, y: number) {
  R(x - 4, y - 7, 9, 7, '#7A5232')
  R(x - 5, y - 8, 11, 2, '#8E6440')
  R(x - 1, y - 20, 3, 12, '#2F6B45')
  R(x - 6, y - 16, 5, 3, '#2F6B45')
  R(x + 2, y - 18, 5, 3, '#2F6B45')
  R(x - 7, y - 18, 3, 3, '#4E9460')
  R(x + 5, y - 21, 3, 4, '#4E9460')
  R(x - 1, y - 23, 3, 4, '#4E9460')
  R(x, y - 22, 1, 2, '#7BC27A')
  R(x - 6, y - 17, 1, 1, '#7BC27A')
}

export function book(R: Rect, x: number, y: number, c: string) {
  R(x + 1, y + 1, 10, 9, '#53422e55')
  R(x, y, 10, 8, c)
  R(x + 1, y + 1, 3, 6, '#ffe6bb')
  R(x + 5, y + 1, 4, 6, '#fff2d6')
  R(x + 6, y + 2, 2, 1, '#a28255')
}

export function cup(R: Rect, x: number, y: number) {
  R(x - 1, y + 4, 8, 2, '#4e392f')
  R(x, y, 5, 5, '#f6e9c6')
  R(x + 1, y, 3, 2, '#714930')
  R(x + 5, y + 1, 2, 3, '#f6e9c6')
  R(x + 5, y + 2, 1, 1, '#805538')
}

export function floorLamp(R: Rect, x: number, y: number) {
  R(x - 5, y - 2, 11, 4, '#573d2b')
  R(x - 4, y - 2, 9, 2, '#f0be73')
  R(x - 1, y - 32, 3, 30, '#423329')
  R(x, y - 31, 1, 28, '#edbf70')
  R(x - 5, y - 39, 11, 2, '#563a25')
  R(x - 7, y - 37, 15, 6, '#563a25')
  R(x - 8, y - 31, 17, 3, '#80532e')
  R(x - 5, y - 38, 11, 8, '#ffdd8a')
  R(x - 6, y - 36, 13, 7, '#ffd17a')
  R(x - 3, y - 37, 4, 7, '#ffe5a8')
  R(x - 7, y - 30, 15, 2, '#f6bf66')
  R(x - 2, y - 28, 5, 1, '#ffefbf')
}

export function teaTable(R: Rect, x: number, y: number, w: number, col: string) {
  R(x, y + 4, w, 19, '#513a2555')
  R(x + 1, y + 1, w - 2, 20, '#573822')
  R(x, y, w, 17, '#815637')
  R(x + 1, y + 1, w - 2, 13, col)
  R(x + 1, y + 2, w - 2, 1, '#e6b980')
  R(x + 1, y + 13, w - 2, 1, '#bf8556')
  for (const dx of [3, w - 6]) R(x + dx, y + 20, 3, 2, '#49321f')
}

export function rug(R: Rect, x: number, y: number, w: number, h: number, shade: string) {
  R(x, y + 2, w, h, '#24140e55')
  R(x, y, w, h, '#6a422c')
  R(x + 1, y + 1, w - 2, h - 2, '#ebcc8b')
  R(x + 3, y + 3, w - 6, h - 6, shade)
  for (let i = 6; i < w - 5; i += 4) {
    R(x + i, y + 1, 1, 2, '#bc9256')
    R(x + i, y + h - 3, 1, 2, '#bc9256')
  }
  for (let j = 7; j < h - 5; j += 6) R(x + 5, y + j, w - 10, 1, '#151e181a')
  for (const a of [x + 6, x + w - 7]) for (const b of [y + 6, y + h - 7]) {
    R(a - 2, b, 5, 1, '#caa564')
    R(a, b - 2, 1, 5, '#caa564')
  }
}

export function shelf(R: Rect, x: number, y: number, w: number) {
  R(x, y + 1, w, 32, '#422d21')
  R(x + 1, y, w - 2, 30, '#865a38')
  R(x - 1, y, w + 2, 2, '#D7AD74')
  for (let j = 0; j < 2; j++) {
    R(x + 3, y + 3 + 12 * j, w - 6, 10, '#382a21')
    for (let i = 0; i < Math.floor((w - 7) / 3); i++) {
      const h = 5 + (j * 7 + i * 5) % 4, bottom = y + 13 + 12 * j
      const c = ['#af7666', '#acbd8b', '#81a6af', '#cdab6b', '#c9886a', '#ae9baf'][(3 * j + i) % 6]
      R(x + 4 + i * 3, bottom - h, 2, h, c)
      R(x + 4 + i * 3, bottom - h + 1, 2, 1, '#f8efb86e')
    }
    R(x + 1, y + 13 + 12 * j, w - 2, 1, '#C99660')
  }
}

export function palm(R: Rect, x: number, y: number) {
  R(x - 10, y - 2, 20, 4, '#33241644')
  R(x - 7, y - 10, 14, 10, '#67432e')
  R(x - 6, y - 8, 11, 7, '#c2774c')
  R(x - 8, y - 11, 16, 4, '#67432e')
  R(x - 7, y - 10, 14, 2, '#efa874')
  R(x - 1, y - 28, 2, 17, '#18412e')
  for (const [dx, dy, c] of [[-9, -23, '#478451'], [8, -26, '#5b925e'], [0, -32, '#84B464'], [5, -19, '#629e55'], [-6, -16, '#79AE60']] as const) {
    R(x + dx - 4, y + dy - 3, 8, 8, '#204b34')
    R(x + dx - 5, y + dy - 2, 10, 5, '#204b34')
    R(x + dx - 3, y + dy - 3, 6, 6, c)
    R(x + dx - 2, y + dy - 3, 4, 1, '#d9e19b')
    R(x + dx - 1, y + dy + 2, 2, 4, '#3d7646')
  }
}

export function loungeChair(R: Rect, x: number, y: number, w: number, dir: 0 | 1) {
  const c = '#417165'
  R(x, y + 3, w, 24, '#301d124c')
  R(x + 1, y + 1, w - 2, 23, '#1c362d')
  R(x, y + 3, w, 17, '#285247')
  R(x + 3, y + 3, w - 6, 16, c)
  R(x + 2, y + 1, w - 4, 2, '#638f77')
  R(x + 5, y + 12, w - 10, 7, '#5d9079')
  for (const xb of [x + 1, x + w - 6]) {
    R(xb, y + 5, 5, 16, '#203e32')
    R(xb, y + 4, 5, 15, '#507f68')
    R(xb, y + 4, 5, 2, '#77a287')
    R(xb + 1, y + 23, 3, 2, '#67432e')
  }
  const px = dir ? x + 7 : x + w - 16
  R(px, y + 6, 9, 9, '#846336')
  R(px + 1, y + 5, 8, 8, '#F1CA73')
  R(px + 2, y + 6, 6, 1, '#FFE5A6')
}
