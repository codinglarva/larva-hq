import { useEffect, useState } from 'react'
import { STAFF } from '../assets/staff'
import owner from '../assets/sprites/owner.svg'
import { activityTable, todayCounts, type DailyRow, type LoadHistory } from '../data/daily'
import type { SessionEvent } from '../domain/types'
import type { Live } from './useLive'

const nav = 'h-8 rounded border border-line2 bg-panel2 px-3 text-sm hover:border-leaf disabled:opacity-40'
const members = [
  { id: 'owner', title: '사장님', short: '사장님', sprite: owner, accent: '#ffdc8c' },
  ...STAFF,
] as const
const pageSize = 7
const number = new Intl.NumberFormat('ko-KR').format

interface Props {
  live: Live
  past: SessionEvent[]
  loadHistory?: LoadHistory
}

export function DailyStats({ live, past, loadHistory }: Props) {
  const today = new Date(live.base).toISOString().slice(0, 10)
  const yesterday = new Date(live.base - 86400000).toISOString().slice(0, 10)
  const [history, setHistory] = useState<DailyRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [page, setPage] = useState(0)
  // 00:05 마감 직후와 연결 복구 시에도 전날 집계를 다시 확인한다.
  const afterClose = live.play.now + 9 * 60 >= 6
  useEffect(() => {
    if (!loadHistory) return
    let closed = false
    setFailed(false)
    setHistory(null)
    setPage(0)
    loadHistory(today).then(
      (rows) => { if (!closed) setHistory(rows) },
      () => { if (!closed) setFailed(true) },
    )
    return () => { closed = true }
  }, [loadHistory, today, afterClose, live.link, retry])

  const current = todayCounts(past, live.play.now, live.ownerSignals)
  const { days, totals, counts } = activityTable(history ?? [], today, current)
  const start = Math.min(page, Math.floor((days.length - 1) / pageSize)) * pageSize
  const visible = days.slice(start, start + pageSize)
  const pending = !!loadHistory && days[1] !== yesterday
  const staffTotal = STAFF.reduce((sum, s) => sum + totals[s.id], 0)
  const cards = [
    ['사장님 요청', totals.owner, '#ffdc8c'],
    ['그중 Guide 학습', totals.guide, '#9bdcf6'],
    ['직원 활동 세션', staffTotal, '#aded84'],
  ] as const

  return (
    <section className="mt-4" aria-label="날짜별 통계">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-sub">
        <h3 className="font-semibold">{history?.length ? `${days.at(-1)} ~ ${today} 누적` : `${today} 오늘`} · 한국 시각</h3>
        <span>{live.link !== 'open' ? '연결 확인 중 · 수신한 기록만 표시' : loadHistory ? '오늘은 실시간 집계' : '모의 기록'}</span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-panel">
        {cards.map(([label, count, color]) => (
          <div key={label} className="px-2 py-4 sm:px-5">
            <p className="text-xs text-sub sm:text-sm">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl" style={{ color }}>{number(count)}</p>
          </div>
        ))}
      </div>
      {pending && (
        <div role="status" className="mt-3 flex items-center justify-between gap-2 text-sm text-sub">
          <p>{failed ? '지난 기록을 불러오지 못했습니다. 오늘 수신한 기록만 표시합니다.'
            : !history ? '지난 기록을 불러오는 중입니다.'
            : !afterClose ? '전날 기록은 00시 05분에 집계합니다.'
            : history.length === 0 ? '저장된 일일 통계가 아직 없습니다.' : '전날 집계가 아직 반영되지 않았습니다.'}</p>
          {(failed || history) && <button className={nav + ' shrink-0'} onClick={() => setRetry(retry + 1)}>다시 조회</button>}
        </div>
      )}
      <div className="mb-2 mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">구성원별 활동</h3>
        {days.length > pageSize && (
          <div className="flex items-center gap-2">
            <button className={nav} disabled={start + pageSize >= days.length} onClick={() => setPage(start / pageSize + 1)}>이전 날짜</button>
            <button className={nav} disabled={!start} onClick={() => setPage(start / pageSize - 1)}>다음 날짜</button>
          </div>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="구성원별 활동 표">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="bg-panel text-xs text-sub">
            <tr>
              <th className="sticky left-0 min-w-[116px] sm:min-w-[220px] bg-panel px-3 py-3 text-left" scope="col">구성원</th>
              <th className="px-3" scope="col">누적</th>
              {visible.map((day) => (
                <th key={day} scope="col" className="px-3">
                  <time dateTime={day}>{day === today ? '오늘' : day.slice(2).replaceAll('-', '.')}</time>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-t border-line hover:bg-panel">
                <th scope="row" className="sticky left-0 min-w-[116px] sm:min-w-[220px] bg-bg px-3 py-3 text-left" style={{ color: m.accent }}>
                  <span className="flex items-center gap-2">
                    <img src={m.sprite} className="pixel h-[22px] w-10 object-contain" alt="" />
                    <span className="hidden sm:inline">{m.title}</span><span className="sm:hidden">{m.short}</span>
                  </span>
                </th>
                <td className="bg-panel px-3 font-bold">{number(totals[m.id])}</td>
                {visible.map((day, i) => (
                  <td className="px-3" key={day}>
                    {number(counts[start + i][m.id])}
                    {m.id === 'owner' && <span className="block text-xs text-sub">Guide {number(counts[start + i].guide)}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-5 text-sub">사장님은 요청마다 한 번, 직원은 하루에 같은 세션을 한 번만 셉니다. Guide 학습은 사장님 요청에 포함됩니다.</p>
    </section>
  )
}
