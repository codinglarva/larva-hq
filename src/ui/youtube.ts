export interface YouTubeLink {
  original: string
  /** YouTube Music은 원본 탭에서만 연다. */
  embed?: string
}

const videoId = /^[\w-]{11}$/
const collectionId = /^[\w-]{1,128}$/

/** 공유 주소에서 영상·목록 ID만 사용한다. 임의 주소, 리디렉션, 공유 추적값을 전달하지 않는다. */
export function youtubeLink(value: string): YouTubeLink | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return
  const { hostname, pathname, searchParams } = url
  const music = hostname === 'music.youtube.com'
  const short = hostname === 'youtu.be'
  if (!music && !short && !['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(hostname)) return

  const path = pathname.replace(/\/$/, '')
  if (music && /^\/browse\/[\w-]{1,128}$/.test(path)) return { original: url.origin + path }
  const list = searchParams.get('list')
  if (list !== null && !collectionId.test(list)) return
  const playlist = !short && path === '/playlist'
  const base = music ? 'https://music.youtube.com' : 'https://www.youtube.com'
  const player = 'https://www.youtube-nocookie.com/embed/'
  if (playlist && list) {
    const original = base + '/playlist?list=' + list
    return music ? { original } : { original, embed: player + 'videoseries?list=' + list }
  }
  const id = short ? path.slice(1)
    : path === '/watch' ? searchParams.get('v')
    : !music && path.match(/^\/(?:shorts|live)\/([\w-]+)$/)?.[1]
  if (!id || !videoId.test(id)) return
  const original = base + '/watch?v=' + id + (list ? '&list=' + list : '')
  return music ? { original } : { original, embed: player + id + (list ? '?list=' + list : '') }
}
