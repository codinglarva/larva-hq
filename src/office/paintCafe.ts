import type { Rect } from './painter'

export function paintCafe(R: Rect) {
  const oak = '#885532', hi = '#eac08a', edge = '#4a3022', cream = '#fff2ce', gold = '#f4c974', pine = '#153329', mint = '#80b77f'
  const cup = (x: number, y: number, c: string) => {
    R(x + 5, y + 1, 3, 4, c)
    R(x + 6, y + 2, 1, 2, oak)
    R(x - 1, y + 5, 8, 1, edge)
    R(x, y, 6, 5, c)
    R(x + 1, y, 4, 2, '#5a3726')
    R(x + 1, y + 2, 1, 2, '#ffffff88')
  }

  // Back panel, shelves and cabinet.
  R(214, 251, 84, 39, '#301f1555')
  R(216, 244, 80, 42, edge)
  R(218, 246, 76, 21, '#315448')
  for (let i = 0; i < 9; i++) R(219 + i * 9, 247, 1, 19, '#284738')
  R(214, 243, 84, 4, oak)
  R(214, 243, 84, 1, hi)
  R(217, 247, 78, 1, '#140d0a66')
  for (let i = 0; i < 3; i++) {
    const x = 221 + i * 8
    R(x, 237, 6, 6, '#ccb38f')
    R(x, 236, 6, 2, edge)
    R(x + 1, 239, 4, 3, [gold, '#ac7256', mint][i])
  }
  for (let x = 249; x < 272; x += 9) cup(x, 237, cream)
  R(278, 237, 11, 6, '#6c412a')
  R(280, 239, 7, 3, '#b97048')
  for (const x of [277, 284, 291]) {
    R(x - 2, 236, 5, 4, pine)
    R(x - 1, 235, 3, 3, mint)
    R(x, 237, 2, 4, '#488350')
  }
  R(292, 238, 1, 14, pine)
  for (let y = 240; y < 252; y += 4) R(y % 8 ? 290 : 292, y, 3, 3, '#6a9e60')
  R(212, 267, 87, 7, edge)
  R(213, 266, 85, 7, hi)
  R(214, 272, 84, 1, '#b8834c')
  R(216, 274, 80, 14, edge)
  R(218, 274, 76, 12, oak)
  for (let i = 0; i < 4; i++) {
    const x = 219 + 19 * i
    R(x, 275, 17, 10, '#684028')
    R(x + 1, 276, 15, 8, '#955f38')
    R(x + 6, 277, 5, 2, edge)
    R(x + 6, 277, 5, 1, gold)
  }

  // Espresso machine, portafilter and grinder.
  R(219, 251, 25, 19, '#251e16')
  R(220, 252, 23, 16, '#397365')
  R(221, 253, 21, 6, pine)
  R(222, 254, 6, 4, '#adc9ac')
  R(223, 255, 3, 1, '#f2ffb6')
  for (let i = 0; i < 3; i++) R(231 + i * 4, 255, 2, 2, [gold, cream, mint][i])
  R(223, 260, 17, 8, '#0a201b')
  R(228, 259, 6, 3, '#cec7a6')
  R(233, 260, 8, 2, pine)
  cup(228, 263, cream)
  R(220, 268, 23, 1, '#c2b79e')
  R(248, 252, 10, 6, edge)
  R(249, 253, 8, 3, '#bb8454')
  R(250, 257, 6, 11, pine)
  R(248, 267, 10, 2, pine)
  R(251, 260, 4, 2, gold)
  cup(263, 264, cream)

  // Potted foliage.
  R(278, 261, 10, 8, '#b56143')
  R(277, 260, 12, 2, '#e9985d')
  R(279, 262, 2, 6, '#eeae72')
  for (const [x, y] of [[276, 254], [284, 250], [289, 255], [281, 256]]) {
    R(x - 2, y - 1, 6, 6, pine)
    R(x - 1, y - 2, 4, 5, '#62a563')
    R(x, y - 2, 2, 2, '#bbd878')
  }

  // Oval tabletop and two round stools.
  R(218, 297, 75, 43, edge)
  R(219, 298, 73, 41, '#e3c28c')
  R(221, 300, 69, 37, '#99714a')
  R(222, 301, 67, 35, '#c99762')
  for (let x = 225; x < 287; x += 5) {
    R(x, 302, 2, 1, hi)
    R(x, 334, 2, 1, hi)
  }
  function oval(x: number, y: number, w: number, h: number, c: string) {
    R(x + 4, y, w - 8, h, c)
    R(x + 2, y + 1, w - 4, h - 2, c)
    R(x, y + 3, w, h - 6, c)
  }
  oval(237, 317, 37, 12, '#3e2d1f44')
  R(247, 321, 17, 5, edge)
  R(252, 314, 7, 10, oak)
  oval(237, 306, 37, 16, edge)
  oval(237, 304, 37, 16, oak)
  oval(238, 304, 35, 14, '#e2b078')
  oval(240, 305, 31, 12, '#c78955')
  R(244, 308, 10, 7, edge)
  R(243, 307, 10, 7, cream)
  R(244, 308, 7, 1, '#adb59c')
  R(244, 310, 4, 1, '#95835f')
  cup(258, 307, cream)
  for (const x of [221, 275]) {
    oval(x, 324, 15, 9, '#31201055')
    R(x + 3, 321, 3, 9, edge)
    R(x + 10, 321, 3, 9, edge)
    R(x + 3, 325, 10, 2, oak)
    oval(x, 315, 15, 10, edge)
    oval(x, 313, 15, 10, pine)
    oval(x + 1, 314, 13, 7, '#578967')
    R(x + 4, 314, 7, 1, mint)
  }
}
