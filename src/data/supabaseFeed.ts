import { createClient } from '@supabase/supabase-js'
import type { DailyRow } from './daily'
import type { LiveFeed, WireEvent } from './source'

/** 누구나 읽을 수 있는 공개 값이다. 넣기·고치기·지우기 권한은 없다. */
const URL = 'https://wiyjolrsxeenmsutdbxl.supabase.co'
const KEY = 'sb_publishable_c25AgW-JENJJ1DTCb90PWw_ooLCdfRa'
const PAGE = 1000

export interface EventRow {
  id: number
  at: string
  session: string
  role: string
  status: string
  project: string | null
}

export function toWire(row: EventRow): WireEvent {
  // DB 전환 중에도 구형 별칭은 프로젝트명으로 노출하지 않는다.
  const project = row.project == null || /^(gh|gl|lo)1_[0-9a-f]{32}$/.test(row.project) ? row.project : '비공개 프로젝트'
  return { at: Date.parse(row.at), session: row.session, role: row.role, status: row.status, project }
}

/** 처음 보는 기록만 통과시킨다. 다시 읽은 기록과 Realtime으로 온 기록이 겹치기 때문이다. */
export function unseen(seen: Set<number>, rows: EventRow[]): EventRow[] {
  return rows.filter((r) => !seen.has(r.id) && !!seen.add(r.id))
}

/**
 * Supabase의 오늘 기록. Realtime은 구독이 준비됐다는 알림 전에 온 기록을 전달하지 않으므로,
 * 그 알림이 올 때마다(처음과 다시 붙었을 때) 오늘 기록을 통째로 다시 읽는다.
 */
export function supabaseFeed(): LiveFeed {
  const sb = createClient(URL, KEY, { auth: { persistSession: false } })
  return {
    async loadHistory(before) {
      const rows: DailyRow[] = []
      for (;;) {
        const { data, error, count } = await sb.from('daily_activity')
          .select('day,role,activity_count,guide_count', { count: 'exact' })
          .lt('day', before)
          .order('day').order('role')
          .range(rows.length, rows.length + PAGE - 1)
        if (error) throw error
        rows.push(...data)
        // 서버의 최대 응답 건수가 PAGE보다 작을 수도 있다.
        if (!data.length || (count != null && rows.length >= count)) return rows
      }
    },
    subscribe(on) {
      const seen = new Set<number>()
      let closed = false
      const push = (rows: EventRow[]) => {
        const fresh = unseen(seen, rows)
        if (fresh.length) on.events(fresh.map(toWire))
      }
      const load = async () => {
        // 재연결 중 새 이벤트가 도착해도 기존 행을 건너뛰지 않는다.
        let after = 0
        for (;;) {
          const { data, error, count } = await sb
            .from('events')
            .select('id,at,session,role,status,project', { count: 'exact' })
            .gt('id', after)
            .order('id')
            .limit(PAGE)
          if (closed) return
          if (error) return on.link('lost')
          push(data as EventRow[])
          if (!data.length || (count != null && data.length >= count)) break
          after = data[data.length - 1].id
        }
        on.link('open')
      }
      const channel = sb
        .channel('events')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, (p) => push([p.new as EventRow]))
        .on('system', {}, (m: { extension?: string; status?: string }) => {
          if (m.extension === 'postgres_changes' && m.status === 'ok') void load()
        })
        .subscribe((status) => {
          if (status !== 'SUBSCRIBED') on.link('lost')
        })
      return () => {
        closed = true
        void sb.removeChannel(channel)
      }
    },
  }
}
