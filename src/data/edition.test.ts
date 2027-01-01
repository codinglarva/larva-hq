import { afterEach, expect, it, vi } from 'vitest'
import { loadEdition, type Article } from './edition'

const article: Article = {
  title: '기사 제목', summary: '원문 요약', source: 'OpenAI',
  date: '2026-12-31', url: 'https://openai.com/index/example', topic: 'ai',
}

function serve(articles: unknown[], date = '2027-01-01') {
  vi.stubGlobal('fetch', async () => Response.json({ date, articles }))
}

afterEach(() => vi.unstubAllGlobals())

it('1면만 있거나 단신까지 있는 지면을 읽는다', async () => {
  serve([article])
  expect(await loadEdition()).toEqual({ date: '2027-01-01', articles: [article] })
  const news = [
    article,
    { ...article, source: 'Google AI', url: 'https://blog.google/ai/products/' },
    { ...article, source: 'Google DeepMind', url: 'https://deepmind.google/blog/security/' },
  ]
  serve(news)
  expect((await loadEdition())?.articles).toEqual(news)
})

it('발행일·기사 날짜·출처·원문 주소·본문이 올바르지 않은 지면은 열지 않는다', async () => {
  serve([article], '2027-02-29')
  expect(await loadEdition()).toBeNull()
  for (const changes of [
    { date: '2027-01-02' }, { source: 'Google AI' }, { topic: 'other' }, { summary: ' ' },
    { url: 'https://openai.com.example.org/' }, { url: 'https://openai.com@host.example/' },
    { url: 'javascript:alert(1)' }, { summary: '<script>bad()</script>' },
  ]) {
    serve([{ ...article, ...changes }])
    expect(await loadEdition()).toBeNull()
  }
  for (const entries of [[], [null], [article, { ...article, url: article.url + '/' }], Array(4).fill(article)]) {
    serve(entries)
    expect(await loadEdition()).toBeNull()
  }
})

it('네트워크 오류나 잘못된 응답으로 다른 기능에 영향을 주지 않는다', async () => {
  vi.stubGlobal('fetch', async () => { throw new TypeError('offline') })
  expect(await loadEdition()).toBeNull()
  vi.stubGlobal('fetch', async () => new Response('<!doctype html>'))
  expect(await loadEdition()).toBeNull()
})
