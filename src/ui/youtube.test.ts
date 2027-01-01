import { expect, it } from 'vitest'
import { youtubeLink } from './youtube'

it.each([
  'https://www.youtube.com/watch?v=00000000000&si=unused&autoplay=1',
  'https://youtu.be/00000000000?t=10',
  'https://youtube.com/shorts/00000000000',
  'https://m.youtube.com/live/00000000000?si=unused',
])('공식 공유 주소에서 영상 ID만 남긴다 (%s)', (url) => {
  expect(youtubeLink(url)).toEqual({
    original: 'https://www.youtube.com/watch?v=00000000000',
    embed: 'https://www.youtube-nocookie.com/embed/00000000000',
  })
})

it('영상과 목록을 구분한다', () => {
  expect(youtubeLink('https://youtube.com/playlist?list=PL_test-0')?.embed)
    .toBe('https://www.youtube-nocookie.com/embed/videoseries?list=PL_test-0')
  expect(youtubeLink('https://youtube.com/watch?v=00000000000&list=PL_test-0')?.embed)
    .toBe('https://www.youtube-nocookie.com/embed/00000000000?list=PL_test-0')
})

it.each(['/watch?v=00000000000', '/playlist?list=PL_test-0', '/browse/MPREb_test'])('Music 공유 주소는 새 탭 전용이다 (%s)', (path) => {
  const original = 'https://music.youtube.com' + path
  expect(youtubeLink(original)).toEqual({ original })
})

it.each([
  '', 'javascript:alert(0)', 'http://youtu.be/00000000000', '//youtu.be/00000000000',
  'https://youtube.com.example.com/watch?v=00000000000', 'https://example.com@youtu.be/00000000000',
  'https://music.youtube.com@evil.test/watch?v=00000000000', 'https://youtu.be:1234/00000000000',
  'https://www.youtube.com/redirect?q=https://example.com', 'https://www.youtube.com/playlist',
  'https://music.youtube.com/watch?v=0', 'https://youtube.com/playlist?list=x%26autoplay%3D1',
  'https://youtu.be/00000000000/extra', 'https://www.youtube.com/watch?v=bad%22%2Fpath',
])('허용하지 않는 주소는 열 수 없다 (%s)', (value) => {
  expect(youtubeLink(value)).toBeUndefined()
})
