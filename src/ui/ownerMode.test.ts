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

it.each(['', '?live=mock', '?live=manual', '?live=manual&demo'])('실시간 사옥은 사장님 이름표와 동작 메뉴를 표시하지 않는다 (%s)', async (query) => {
  const html = await renderOffice(query)
  expect(html).not.toContain('data-owner=')
  expect(html).toContain('사장님 · 부재') // 스크린 리더용 상태는 보존한다.
  expect(html).not.toContain('사장님 동작 미리보기')
  expect(html.match(/data-staff=/g)).toHaveLength(6)
  expect(html.match(/data-tag=/g)).toHaveLength(6)
})

it.each(['?demo', '?t=45', '?pause=1'])('데모에서 사장님 동작을 고를 수 있다 (%s)', async (query) => {
  const html = await renderOffice(query)
  expect(html).toContain('aria-label="사장님 동작 미리보기"')
  expect(html).toMatch(/<footer[^>]*>.*<button[^>]*data-owner="work"/)
  expect(html.split('<footer')[0]).not.toContain('data-owner=')
})
