/** 수집 함수가 받는 기록 한 건. 이 밖의 값은 받지 않는다. */
export interface IngestEvent {
  session: string
  role: string
  status: string
  project: string | null
}

const ROLES = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']
const STATUSES = ['working', 'review', 'waiting', 'done', 'idle', 'error']
const FIELDS = ['session', 'role', 'status', 'project']
/** 훅이 만든 해시만 받는다. 원래 세션 ID나 경로가 그대로 올 수 없다. */
const SESSION = /^[0-9a-f]{16,64}$/
/** 별칭은 글자·숫자·공백·점·밑줄·붙임표만. 경로 구분자는 들어올 수 없다. */
const PROJECT = /^[\p{L}\p{N} ._-]{1,40}$/u

export type Checked = { ok: true; event: IngestEvent } | { ok: false; error: string }

export function checkEvent(body: unknown): Checked {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, error: 'body must be an object' }
  const b = body as Record<string, unknown>
  const extra = Object.keys(b).find((k) => !FIELDS.includes(k))
  if (extra !== undefined) return { ok: false, error: `unknown field: ${extra.slice(0, 20)}` }
  if (typeof b.session !== 'string' || !SESSION.test(b.session)) return { ok: false, error: 'session must be a hex hash' }
  if (b.role === 'owner') {
    if (b.session.length !== 32 || b.project !== null || typeof b.status !== 'string' || !['working', 'guide', 'done'].includes(b.status))
      return { ok: false, error: 'invalid owner signal' }
    return { ok: true, event: { session: b.session, role: 'owner', status: b.status, project: null } }
  }
  if (typeof b.role !== 'string' || !ROLES.includes(b.role)) return { ok: false, error: 'role is not allowed' }
  if (typeof b.status !== 'string' || !STATUSES.includes(b.status)) return { ok: false, error: 'status is not allowed' }
  if (b.project !== undefined && b.project !== null && (typeof b.project !== 'string' || !PROJECT.test(b.project)))
    return { ok: false, error: 'project must be a short alias' }
  return { ok: true, event: { session: b.session, role: b.role, status: b.status, project: (b.project as string | null | undefined) ?? null } }
}

/** 길이와 내용이 드러나지 않게 비교한다 */
export function sameKey(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false
  const enc = new TextEncoder()
  const a = enc.encode(given)
  const b = enc.encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]
  return diff === 0
}
