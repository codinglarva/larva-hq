import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ProjectCover } from './ProjectCover'
import { COVER_H, COVER_W, paintLandscape } from './paintLandscape'

function landscape(id: string) {
  const pixels = new Uint32Array(COVER_H * COVER_W)
  paintLandscape(id, (x, y, w, h, color) => {
    const value = parseInt(color.slice(1), 16)
    if (x >= COVER_W || x + w <= 0) return
    for (let row = Math.max(0, y); row < Math.min(COVER_H, y + h); row++) {
      const offset = row * COVER_W
      pixels.fill(value, offset + Math.max(0, x), offset + Math.min(COVER_W, x + w))
    }
  })
  return pixels
}

it('익명 ID 앞자리가 같아도 전체 ID로 풍경을 구분하며 순서가 달라져도 같은 표지를 그린다', () => {
  const id = 'gh1_a7f2a871f3a56cd1ed078b994be0ca15'
  const first = landscape(id)
  const other = landscape(id.slice(0, -1) + '6')
  expect(first.some((pixel, index) => pixel !== other[index])).toBe(true)
  expect(landscape(id)).toEqual(first)
})

it.each(['larva-hq', '예전_별칭', '혼자 작업', 'gl1_f12733e4d26a8cf821afde513904f025', 'lo1_c08464a7f192c071db419ed1ab183ac1'])(
  '%s 표지는 빈 픽셀 없이 그려진다', (id) => {
    expect(landscape(id).includes(0)).toBe(false)
  },
)

it('비공개 프로젝트는 고정 금고 표지를 쓰고 일반 프로젝트의 표지는 서버 렌더링에 캔버스 API가 필요 없다', () => {
  const markup = (id: string) => renderToStaticMarkup(createElement(ProjectCover, { id }))
  expect(markup('비공개 프로젝트')).toContain('<img ')
  expect(markup('larva-hq')).toContain('<canvas ')
})
