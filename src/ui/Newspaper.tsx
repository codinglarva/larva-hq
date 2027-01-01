import { useEffect, useRef, useState } from 'react'
import { editionDay } from '../data/desk'
import { loadEdition, type Article, type Edition } from '../data/edition'
import { PressArt } from './PressArt'
import './paper.css'

const readKey = 'larva-hq:paper:v1'

export function useEdition(open: boolean) {
  const [issue, setIssue] = useState<Edition | null>()
  const [read, mark] = useState(() => {
    try { return localStorage.getItem(readKey) } catch { return null }
  })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    let fetching = false
    async function update() {
      if (fetching) return
      fetching = true
      const pending = new AbortController()
      const cancel = () => pending.abort()
      const timeout = setTimeout(cancel, 12_000)
      abort.signal.addEventListener('abort', cancel)
      const next = await loadEdition(pending.signal)
      clearTimeout(timeout)
      abort.signal.removeEventListener('abort', cancel)
      if (!abort.signal.aborted) setIssue(prev => next && (!prev || next.date >= prev.date) ? next : prev ?? null)
      fetching = false
    }
    void update()
    const timer = setInterval(() => { if (!document.hidden) void update() }, 15 * 60_000)
    return () => { abort.abort(); clearInterval(timer) }
  }, [retry, open])
  useEffect(() => {
    if (!open || !issue) return
    mark(issue.date)
    try { localStorage.setItem(readKey, issue.date) } catch { /* 이 탭만 반영한다. */ }
  }, [open, issue])
  return { issue, unread: !!issue && read !== issue.date, refresh: () => setRetry(n => n + 1) }
}

const dateLabel = (day: string) => day.replaceAll('-', '. ')
function Story({ article, lead, still }: { article: Article; lead: boolean; still: boolean }) {
  const Heading = lead ? 'h2' : 'h3'
  return (
    <section>
      <div className="paper-source">{lead && <b>1면</b>}{article.source} &nbsp; · &nbsp; {dateLabel(article.date)}</div>
      <Heading>{article.title}</Heading>
      {lead && <PressArt topic={article.topic} still={still} />}
      <p>{article.summary}</p>
      <a href={article.url} target="_blank" rel="noreferrer" aria-label={article.source + ' 원문 보기'}>발표 원문 보기 ↗</a>
    </section>
  )
}

export function Newspaper({ edition, still, onClose }: {
  edition: ReturnType<typeof useEdition>; still: boolean; onClose: () => void
}) {
  const { issue, refresh } = edition
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={dialog} className="paper-window" aria-label="애벌레일보" onCancel={onClose}
      onClick={e => { if (e.target === dialog.current) onClose() }}>
      <article className="newspaper">
        <div className="paper-ribbon">
          <span>{issue ? dateLabel(issue.date) + ' 발행' : 'AI 소식'}</span>
          {issue && issue.date < editionDay(Date.now()) && <span>오늘 호 준비 중</span>}
          <button type="button" onClick={onClose}>사옥 복귀 ↗</button>
        </div>
        <div className="paper-mast"><span>THE LARVA<br />DAILY</span><h1>애벌레일보</h1><span>기술 · 연구<br />AI 소식</span></div>
        <div className="paper-sub">CODINGLARVA STUDIO <b>✦</b> 사장실에서 읽는 인공지능 소식</div>
        {issue ? (
          <div className="paper-columns">
            <Story article={issue.articles[0]} lead still={still} />
            {issue.articles.length > 1 && <div>{issue.articles.slice(1).map(a =>
              <Story key={a.url} article={a} lead={false} still={still} />)}</div>}
          </div>
        ) : <div className="paper-empty" role="status">{issue === undefined ? '지면을 펼치고 있어요.' :
          <>신문을 가져오지 못했어요. <button type="button" onClick={refresh}>다시 시도</button></>}</div>}
        <footer>공식 발표 모음 &nbsp; · &nbsp; 기사 날짜는 원문 기준 <span>1 / 1</span></footer>
      </article>
    </dialog>
  )
}
