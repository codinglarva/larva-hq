// 훅이 보낸 기록을 검사해 events 테이블에 넣는다. 시각은 DB가 받은 때로 적는다.
import { checkEvent, sameKey } from './validate.ts'

const MAX_BODY = 1024

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  if (!sameKey(req.headers.get('x-ingest-key'), Deno.env.get('INGEST_KEY'))) return reply(401, { error: 'bad ingest key' })

  const text = await req.text()
  if (text.length > MAX_BODY) return reply(413, { error: 'body too large' })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return reply(400, { error: 'body must be JSON' })
  }
  const checked = checkEvent(body)
  if (!checked.ok) return reply(400, { error: checked.error })

  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/events`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'return=minimal' },
    body: JSON.stringify(checked.event),
  })
  if (!res.ok) {
    console.error('insert failed', res.status, await res.text())
    return reply(502, { error: 'store failed' })
  }
  return reply(201, { ok: true })
})
