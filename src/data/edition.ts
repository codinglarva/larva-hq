const hosts = {
  OpenAI: 'openai.com',
  'Google DeepMind': 'deepmind.google',
  'Google AI': 'blog.google',
} as const

export interface Article {
  title: string
  summary: string
  source: keyof typeof hosts
  date: string
  url: string
  topic: 'animation' | 'security' | 'ai'
}

/** 발행일은 한국 날짜, 기사 날짜는 원문 표기 기준. 첫 기사가 1면이다. */
export interface Edition {
  date: string
  articles: Article[]
}

function validDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const time = Date.parse(day)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day
}

function validArticle(article: Partial<Article> | null, day: string): article is Article {
  if (typeof article?.source !== 'string' || !Object.hasOwn(hosts, article.source)) return false
  const { title, summary, url, source, topic, date } = article
  return !!(
    validDay(date) && date <= day &&
    typeof title === 'string' && title.trim() && title.length <= 160 &&
    typeof summary === 'string' && summary.trim() && summary.length <= 500 &&
    !/[<>]/.test(title + summary) &&
    typeof topic === 'string' && ['animation', 'security', 'ai'].includes(topic) &&
    typeof url === 'string' && url.startsWith(`https://${hosts[source]}/`) &&
    /^https:\/\/[a-z.]+\/[a-z\d/_-]+$/i.test(url)
  )
}

/** 공개된 정적 지면만 읽는다. 잘못된 지면이나 수신 실패로 사옥 초기화를 막지 않는다. */
export async function loadEdition(signal?: AbortSignal): Promise<Edition | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}edition.json`, { cache: 'no-store', signal })
    if (!response.ok) return null
    const { date, articles } = await response.json()
    if (!validDay(date) || !Array.isArray(articles) || articles.length < 1 || articles.length > 3) return null
    if (!articles.every((article) => validArticle(article, date))) return null
    if (new Set(articles.map((article) => article.url.replace(/\/+$/, ''))).size !== articles.length) return null
    return { date, articles }
  } catch {
    return null
  }
}
