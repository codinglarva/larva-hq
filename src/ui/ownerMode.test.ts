import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

// 첫 화면에 사장님 조작이 노출되는지만 확인한다. 캔버스와 네트워크는 필요 없다.
vi.mock('../office/OfficeScene', () => ({ OfficeScene: class {} }))
afterEach(() => vi.unstubAllGlobals())

async function renderOffice(search: string) {
  vi.stubGlobal('location', { search })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const { App } = await import('./App')
  return renderToStaticMarkup(createElement(App))
}

it.each(['', '?live=mock', '?live=manual', '?live=manual&demo'])('실시간 사옥은 읽기 전용 이름표만 표시한다 (%s)', async (query) => {
  const html = await renderOffice(query)
  expect(html).toContain('data-owner="away"')
  expect(html).toContain('사장님')
  expect(html).not.toContain('사장님 동작 미리보기')
  expect(html).not.toMatch(/<button[^>]*data-owner=/)
})

it.each(['?demo', '?t=45', '?pause=1'])('데모에서 사장님 동작을 고를 수 있다 (%s)', async (query) => {
  const html = await renderOffice(query)
  expect(html).toContain('aria-label="사장님 동작 미리보기"')
  expect(html).toMatch(/<button[^>]*data-owner="work"/)
})
