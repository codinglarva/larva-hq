import type { RoleId } from '../assets/staff'
import type { Rect } from './painter'

/** 화면의 강조 위치와 몸짓을 같은 시각에서 계산한다. 실제 작업 내용이나 진행률과는 무관하다. */
interface WorkFrame {
  cursor: number
  head: number
  back?: number
  tail?: number
  shift?: number
}

const BARS = [3, 7, 5, 8]
const TAPS = [0, 3, 6, 10, 12]
const CODE_LINES = [8, 5, 9, 4]
const SWATCHES = ['#E995A5', '#AF96ED', '#77CFBB']

export function workFrame(id: RoleId, t: number): WorkFrame {
  switch (id) {
    case 'analyst': {
      // 높은 막대와 낮은 막대를 번갈아 읽는다.
      const cursor = Math.floor(t * 1.5) % BARS.length
      return { cursor, head: Math.round((5 - BARS[cursor]) / 3) }
    }
    case 'architect': {
      // 위쪽 노드에서 아래쪽 가지까지, 고개를 먼저 들고 등이 뒤따른다.
      const cursor = Math.floor(t * 4) % 12
      return { cursor, head: cursor < 3 ? -1 : 0, back: cursor >= 2 && cursor < 5 ? -1 : 0 }
    }
    case 'designer': {
      // 색을 바꿀 때 꼬리를 들고 살짝 물러나 시안을 본다.
      const cursor = Math.floor(t / 1.25) % SWATCHES.length
      const lean = t % 1.25 < 0.45
      return { cursor, head: 0, tail: lean ? -1 : 0, shift: lean ? -1 : 0 }
    }
    case 'implementer': {
      // 세 번, 두 번 타이핑한 뒤 코드를 읽는다.
      const beat = Math.floor(t * 6) % 19
      const cursor = TAPS.filter((n) => n <= beat).length
      return { cursor, head: TAPS.includes(beat) ? 1 : 0 }
    }
    case 'verifier': {
      // 항목 하나를 짚을 때마다 두 번 끄덕인다.
      const beat = Math.floor(t * 6) % 18
      const tap = beat % 6
      return { cursor: Math.floor(beat / 6), head: tap === 0 || tap === 2 ? 1 : 0, tail: tap === 2 ? -1 : 0 }
    }
    case 'reviewer': {
      // 두 열을 번갈아 보며 윗줄부터 아랫줄까지 읽는다.
      const cursor = Math.floor(t * 2) % 8
      const head = cursor < 2 ? -1 : cursor >= 6 ? 1 : 0
      return { cursor, head, back: head === -1 ? -1 : 0, shift: cursor % 2 }
    }
  }
}

/** 각 책상의 14×11 화면만 그린다. */
export function paintWorkScreen(R: Rect, x: number, y: number, id: RoleId, t: number) {
  const { cursor } = workFrame(id, t)
  const bright = '#F4FFE8'
  switch (id) {
    case 'analyst':
      R(x, y, 14, 11, '#332920')
      R(x + 1, y + 9, 12, 1, '#786345')
      BARS.forEach((h, i) => R(x + 1 + i * 3, y + 9 - h, 2, h, i === cursor ? '#FFE39F' : '#BB8042'))
      break
    case 'architect': {
      R(x, y, 14, 11, '#152D42')
      R(x + 6, y + 3, 1, 3, '#548CAF')
      R(x + 2, y + 5, 10, 1, '#548CAF')
      const branch = cursor < 6 ? 2 : 11
      for (const col of [2, 11]) {
        R(x + col, y + 6, 1, 1, '#548CAF')
        R(x + col - 1, y + 7, 3, 3, branch === col && cursor % 6 >= 4 ? bright : '#73BDE8')
      }
      R(x + 5, y + 1, 4, 3, cursor % 6 < 2 ? bright : '#73BDE8')
      if (cursor % 6 === 2) R(x + 6, y + 4, 1, 2, bright)
      if (cursor % 6 === 3) R(x + Math.min(6, branch), y + 5, Math.abs(6 - branch) + 1, 1, bright)
      break
    }
    case 'designer':
      R(x, y, 14, 11, '#352541')
      R(x + 1, y + 1, 8, 5, SWATCHES[cursor])
      R(x + 1, y + 7, 7, 1, '#D7B9F5')
      R(x + 1, y + 9, 4, 1, '#9C83BB')
      SWATCHES.forEach((c, i) => R(x + 10, y + 1 + i * 3, 3, 2, c))
      R(x + 9, y + 1 + cursor * 3, 1, 2, bright)
      break
    case 'implementer':
      R(x, y, 14, 11, '#12301F')
      CODE_LINES.forEach((w, i) => R(x + 1 + (i % 2) * 2, y + 1 + i * 2, w, 1, i % 2 ? '#ADED84' : '#72B396'))
      R(x + 1, y + 9, cursor * 2, 1, '#ADED84')
      R(x + 2 + cursor * 2, y + 8, 1, 2, bright)
      break
    case 'verifier':
      R(x, y, 14, 11, '#3D2A28')
      for (let i = 0; i < 3; i++) {
        const line = y + 1 + i * 3
        if (cursor === i) R(x, line, 14, 3, '#825449')
        R(x + 1, line, 2, 2, cursor === i ? bright : '#CC866E')
        R(x + 4, line + 1, 8 - i, 1, '#FFD4BD')
      }
      break
    case 'reviewer':
      R(x, y, 14, 11, '#17243C')
      R(x + 6, y + 1, 1, 9, '#415576')
      for (let i = 0; i < 4; i++) {
        R(x + 1, y + 1 + i * 2, 4 - i % 2, 1, i === 1 ? '#F28C89' : '#879FC7')
        R(x + 8, y + 1 + i * 2, 3 + i % 2, 1, i === 1 ? '#ADED84' : '#A9C4F5')
      }
      R(x + 1 + (cursor % 2) * 7, y + 2 + Math.floor(cursor / 2) * 2, 4, 1, bright)
      break
  }
}
