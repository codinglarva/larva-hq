import { useEffect, useRef, useState, type ReactNode } from 'react'
import { STAFF } from '../assets/staff'
import { activityTable, activityWeek, todayCounts, type Counts, type DailyRow, type LoadHistory } from '../data/daily'
import type { SessionEvent } from '../domain/types'
import { Icon } from './Icon'
import { Sprite } from './Sprite'
import type { Live } from './useLive'
import './daily.css'

const members = [{ id: 'owner', title: '사장님', short: '사장님' }, ...STAFF] as const
const number = new Intl.NumberFormat('ko-KR').format
const sessions = (counts: Counts) => STAFF.reduce((sum, s) => sum + counts[s.id], 0)
const dateLabel = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`
const dayLabel = (day: string) => `${Number(day.slice(8))}일`

interface Props {
  live: Live
  past: SessionEvent[]
  loadHistory?: LoadHistory
  children: ReactNode
}

export function DailyStats({ live, past, loadHistory, children }: Props) {
  const today = new Date(live.base).toISOString().slice(0, 10)
  const yesterday = new Date(live.base - 86400000).toISOString().slice(0, 10)
  const [history, setHistory] = useState<DailyRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState('')
  const rail = useRef<HTMLElement>(null)
  // 00:05 마감 직후와 연결 복구 시에도 전날 집계를 다시 확인한다.
  const afterClose = live.play.now + 9 * 60 >= 6
  useEffect(() => {
    if (!loadHistory) return
    let closed = false
    setFailed(false)
    setHistory(null)
    setPage(0)
    setSelected('')
    loadHistory(today).then(
      (rows) => { if (!closed) setHistory(rows) },
      () => { if (!closed) setFailed(true) },
    )
    return () => { closed = true }
  }, [loadHistory, today, afterClose, live.link, retry])

  const current = todayCounts(past, live.play.now, live.ownerSignals)
  const table = activityTable(history ?? [], today, current)
  const week = activityWeek(table, page)
  const { days, totals } = week
  const first = days[0].day
  const last = days[6].day
  const active = days.find((d) => d.day === selected && d.counts) ?? days.filter((d) => d.counts).at(-1)!
  const detail = active.counts!
  const peak = Math.max(1, ...days.map(({ counts }) => counts ? sessions(counts) : 0))
  const pending = !!loadHistory && table.days[1] !== yesterday
  const cards = [
    ['staff', '직원 활동', sessions(totals), '세션', '#b9ef8d'],
    ['crown', '사장님 요청', totals.owner, '건', '#ffcf84'],
    ['book', '그중 Guide 학습', totals.guide, '건', '#a9d8ff'],
  ] as const
  const selectDay = (day: string) => {
    setSelected(day)
    if (window.matchMedia('(max-width: 970px)').matches) rail.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <div className="page-zone stats-zone">
        {children}
        <div className="stats-range">
          <div>
            <button aria-label="이전 날짜" disabled={!week.hasOlder} onClick={() => setPage(week.page + 1)}><Icon name="left" size={18} /></button>
            <strong>{dateLabel(first)} – {dateLabel(last)}</strong>
            <button aria-label="다음 날짜" disabled={!week.page} onClick={() => setPage(week.page - 1)}><Icon name="right" size={18} /></button>
          </div>
          <span>{!loadHistory && '모의 기록 · '}{first.slice(0, 4) !== last.slice(0, 4) && first.slice(0, 4) + '–'}{last.slice(0, 4)}년 · 한국 시각</span>
        </div>
        {live.link !== 'open' && <p className="stats-notice" role="status">연결 확인 중 · 수신한 기록만 표시</p>}
        {pending && (
          <div role="status" className="stats-notice">
            <p>{failed ? '지난 기록을 불러오지 못했습니다. 오늘 수신한 기록만 표시합니다.'
              : !history ? '지난 기록을 불러오는 중입니다.'
              : !afterClose ? '전날 기록은 00시 05분에 집계합니다.'
              : history.length === 0 ? '저장된 일일 통계가 아직 없습니다.' : '전날 집계가 아직 반영되지 않았습니다.'}</p>
            {(failed || history) && <button onClick={() => setRetry(retry + 1)}>다시 조회</button>}
          </div>
        )}
        <div className="stats-metrics" role="group" aria-label="선택한 기간 합계">
          {cards.map(([icon, label, count, unit, color]) => (
            <div key={icon}>
              <div><span style={{ color }}><Icon name={icon} size={18} /></span>{label}</div>
              <strong style={{ color }}>{number(count)}</strong><small>{unit}</small>
            </div>
          ))}
        </div>
        <section className="stats-matrix">
          <div className="panel-heading">
            <h2><Icon name="timeline" />구성원별 활동</h2>
            <span className="stats-legend" aria-hidden="true">적음<i /><i /><i /><i />많음</span>
          </div>
          <div className="stats-table">
            <table aria-label="구성원별 활동 표">
              <thead>
                <tr>
                  <th scope="col">구성원</th>
                  {days.map(({ day, weekday, counts }) => (
                    <th key={day} scope="col">
                      <button disabled={!counts} aria-pressed={day === active.day} onClick={() => selectDay(day)}>
                        <time dateTime={day}>{day === today ? '오늘' : dayLabel(day)}</time><small>{weekday}</small>
                      </button>
                    </th>
                  ))}
                  <th scope="col">합계</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <th scope="row"><div><Sprite id={m.id} scale={1} /><span>{m.title}</span><b>{m.short}</b></div></th>
                    {days.map(({ day, counts }) => (
                      <td key={day}>
                        {counts ? (
                          <button
                            data-heat={Math.min(4, Math.ceil(counts[m.id] * 0.45))}
                            aria-pressed={day === active.day}
                            aria-label={`${dateLabel(day)} ${m.title} ${counts[m.id]}${m.id === 'owner' ? '건' : '세션'}`}
                            onClick={() => selectDay(day)}
                          >{number(counts[m.id])}</button>
                        ) : '–'}
                      </td>
                    ))}
                    <td><strong>{number(totals[m.id])}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>사장님은 요청 건수로, 직원은 하루 동안 참여한 세션 수로 집계해요.{days.some((d) => !d.counts) && ' – 표시는 집계 자료가 없는 날이에요.'}</p>
        </section>
        {history?.length ? (
          <details className="stats-all">
            <summary>전체 누적 · 직원 {number(sessions(table.totals))}세션 · 사장님 {number(table.totals.owner)}건 · Guide {number(table.totals.guide)}건</summary>
            <p>{table.days.at(-1)} – {today}</p>
            <ul>{STAFF.map((s) => <li key={s.id}>{s.title} {number(table.totals[s.id])}세션</li>)}</ul>
          </details>
        ) : null}
      </div>
      <aside className="page-rail daily" ref={rail} aria-label="일별 상세">
        <section>
          <div className="panel-heading"><h2><Icon name="activity" />일별 직원 세션</h2></div>
          <div className="daily-bars">
            {days.map(({ day, counts }) => (
              <button
                key={day} disabled={!counts} aria-pressed={active.day === day}
                aria-label={`${dateLabel(day)} 직원 ${counts ? number(sessions(counts)) + '세션' : '미집계'}`}
                onClick={() => setSelected(day)}
              >
                <b>{counts ? number(sessions(counts)) : '–'}</b>
                <i style={{ height: counts ? `${sessions(counts) / peak * 76}%` : 0 }} />
                <small>{dayLabel(day)}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="daily-summary" aria-live="polite">
          <div className="panel-heading"><h2><Icon name="calendar" />{dateLabel(active.day)} {active.weekday}요일</h2></div>
          <div className="daily-owner">
            <Sprite id="owner" scale={1.24} />
            <div><b>사장님</b><small>Guide 학습 {number(detail.guide)}건 포함</small></div>
            <strong>{number(detail.owner)}건</strong>
          </div>
          <h3>직원 활동 <strong>{number(sessions(detail))}세션</strong></h3>
          <ul>{STAFF.map((s) => (
            <li key={s.id}><Sprite id={s.id} scale={1.03} /><b>{s.title}</b><span>{number(detail[s.id])}세션</span></li>
          ))}</ul>
        </section>
      </aside>
    </>
  )
}
