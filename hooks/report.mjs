#!/usr/bin/env node
// 에이전트 훅 입력에서 역할과 상태만 골라 Larva HQ 수집 함수로 보낸다.
//
// Codex와 Claude Code의 훅이 stdin으로 주는 JSON을 읽는다. 프롬프트, 경로, 파일 이름은 보내지 않는다.
// 프로젝트는 project.mjs가 내 기기에서 가려 익명 ID나 "비공개 프로젝트"로만 보낸다.
// 어떤 경우에도 출력 없이 0으로 끝나 에이전트 세션을 막지 않는다.
import { createHash, createHmac, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ROLES = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']
const REVIEWING = ['verifier', 'reviewer']
const REFRESH_MS = 3 * 60_000
const HOME = process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')

/** 같은 에이전트의 로컬 상태 파일을 찾는 키. */
function sessionHash(event) {
  return createHash('sha256').update(`${event.session_id ?? ''}:${event.agent_id}`).digest('hex').slice(0, 32)
}

/** 병렬 도구가 끝나도 한 번만 갱신하고, 종료된 호출의 파일은 다시 만들지 않는다. */
function claimRefresh(waiting) {
  const file = waiting + '.project'
  const due = () => {
    const saved = fs.statSync(file, { throwIfNoEntry: false })
    return saved && (fs.existsSync(waiting) || Date.now() - saved.mtimeMs >= REFRESH_MS)
  }
  if (!due()) return false
  const lock = file + '.lock'
  try {
    fs.writeFileSync(lock, '', { flag: 'wx', mode: 0o600 })
  } catch {
    // 이전 훅이 강제로 종료됐다면 다음 도구 사용 때 다시 시도할 수 있게 한다.
    const old = fs.statSync(lock, { throwIfNoEntry: false })
    if (old && Date.now() - old.mtimeMs > 30_000) fs.rmSync(lock, { force: true })
    return false
  }
  try {
    if (!due()) return false
    const now = new Date()
    fs.utimesSync(file, now, now)
    fs.rmSync(waiting, { force: true })
    return true
  } finally {
    fs.rmSync(lock, { force: true })
  }
}

/** 보낼 상태. 보낼 것이 없으면 null. waiting은 이 세션의 입력 대기 표시 파일이다. */
function statusOf(event, waiting) {
  const active = REVIEWING.includes(event.agent_type) ? 'review' : 'working'
  switch (event.hook_event_name) {
    case 'SubagentStart':
      fs.rmSync(waiting, { force: true })
      return active
    case 'SubagentStop':
      fs.rmSync(waiting, { force: true })
      return 'done'
    case 'PermissionRequest':
      if (!fs.existsSync(waiting + '.project')) return null
      fs.writeFileSync(waiting, '')
      return 'waiting'
    case 'PostToolUse':
      return claimRefresh(waiting) ? active : null
    default:
      return null
  }
}

/**
 * 한 세션은 처음 정한 분류로 끝까지 보낸다. 도중에 원격을 연결해도 시작과 완료가 같은 프로젝트에 남는다.
 * 회사 폴더로 가려지면 언제든 회사가 먼저다. 분류는 내 기기의 state 폴더에만 적고 완료하면 지운다.
 */
function settled(file, now, event) {
  let found = now
  // 종료 후 같은 에이전트를 다시 불러도 앞선 호출의 지연 신호와 섞이지 않게 한다.
  let call = event === 'SubagentStart' ? randomBytes(16).toString('hex') : undefined
  let movedToCompany = false
  try {
    const kept = event === 'SubagentStart' ? null : JSON.parse(fs.readFileSync(file, 'utf8'))
    const fine = kept?.project == null || kept.project === '비공개 프로젝트' || /^(gh|gl|lo)1_[0-9a-f]{32}$/.test(kept.project)
    const valid = typeof kept?.kind === 'string' && fine
    if (valid && typeof kept.call === 'string' && /^[0-9a-f]{32}$/.test(kept.call)) call = kept.call
    if (event !== 'SubagentStart' && !valid) return null
    movedToCompany = valid && kept.project && kept.kind !== 'company' && now.kind === 'company'
    if (valid && !movedToCompany) found = { kind: kept.kind, project: kept.project ?? null, reason: kept.reason }
  } catch {
    return null
  }
  found = { ...found, call }
  try {
    if (event === 'SubagentStop') fs.rmSync(file, { force: true })
    else if (event === 'PostToolUse') {
      // 시각은 claimRefresh에서 기록했다. 회사 폴더로 옮긴 경우에만 내용을 바꾼다.
      if (movedToCompany) {
        const fd = fs.openSync(file, 'r+')
        try {
          fs.ftruncateSync(fd)
          fs.writeFileSync(fd, JSON.stringify(found))
        } finally {
          fs.closeSync(fd)
        }
      }
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, JSON.stringify(found), { mode: 0o600 })
    }
  } catch {
    if (event === 'SubagentStart') return null
  }
  return found
}

/** 진단용 기록(last.json)을 내 기기에만 남긴다. 역할 이름과 상태, 시각뿐이고 경로나 요청 내용은 적지 않는다. */
function note(patch) {
  try {
    const file = path.join(HOME, 'last.json')
    let last = {}
    try {
      last = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {}
    fs.mkdirSync(HOME, { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ ...last, ...patch }, null, 2) + '\n', { mode: 0o600 })
  } catch {}
}

function send(config, body, timeout = 3000) {
  return fetch(config.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-ingest-key': config.key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
    redirect: 'error',
  })
}

const nonempty = (value) => typeof value === 'string' && value.trim().length > 0
// Codex의 $스킬 호출과 Markdown 스킬 멘션만 확인한다. 일반 문장 속 Guide는 추측하지 않는다.
const GUIDE = /(?:^|\s)\$(?:codinglarva-studio:)?harness-guide(?=$|[\s,.!?])|\[\$?(?:codinglarva-studio:)?harness-guide\]\(skill:\/\/[^\s)]+\/harness-guide\)/

/** 대화 본문과 프로젝트 구분은 기기를 떠나지 않는다. 같은 턴의 시작과 종료만 이어진다. */
async function reportOwner(event, at) {
  if (event.agent_id != null || event.agent_type != null || !nonempty(event.session_id) || !nonempty(event.turn_id)) return
  const config = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'))
  if (config.owner !== true || !nonempty(config.projectKey) || !nonempty(config.key)) return
  const name = event.hook_event_name
  if (name === 'UserPromptSubmit' && !nonempty(event.prompt)) return
  const { classify } = await import('./project.mjs')
  const found = classify(event.cwd, config)
  const file = path.join(HOME, 'last-owner.json')
  const record = (result) => fs.writeFileSync(file, JSON.stringify({ at, event: name, ...result }) + '\n', { mode: 0o600 })
  if (!found.project) return record({ reason: found.reason })
  const session = createHmac('sha256', config.projectKey)
    .update(JSON.stringify(['larva-hq:owner', event.session_id, event.turn_id]))
    .digest('hex').slice(0, 32)
  const status = name === 'UserPromptSubmit' ? (GUIDE.test(event.prompt) ? 'guide' : 'working') : 'done'
  try {
    const res = await send(config, { session, role: 'owner', status, project: null }, name === 'Interrupt' ? 2000 : 3000)
    record({ status, result: res.status })
  } catch {
    record({ status, result: 'error' })
  }
}

async function main() {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'))
  if (!event) return
  const at = new Date().toISOString()
  const name = event.hook_event_name
  const { OWNER_EVENTS, STAFF_EVENTS } = await import('./events.mjs')
  if (OWNER_EVENTS.includes(name)) return reportOwner(event, at)
  if (!STAFF_EVENTS.includes(name)) return
  note({ hook: { at, event: name } })
  if (event.agent_id || event.agent_type) note({ agent: { at, event: name, agent_type: typeof event.agent_type === 'string' ? event.agent_type.slice(0, 40) : null } })
  if (!ROLES.includes(event.agent_type) || !event.agent_id) return
  const session = sessionHash(event)
  const status = statusOf(event, path.join(HOME, 'state', session))
  if (!status) return
  const sent = { at, role: event.agent_type, status }
  try {
    const config = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'))
    // 함께 설치되는 파일이 없어도 조용히 끝나도록 여기서 불러온다
    const { classify } = await import('./project.mjs')
    const found = settled(path.join(HOME, 'state', `${session}.project`), classify(event.cwd, config), event.hook_event_name)
    if (!found) return
    // 진단 기록에는 분류 이름과 제외 사유만 남긴다. ID, 경로, 원격 주소는 적지 않는다.
    note({ project: { at, kind: found.kind, reason: found.reason ?? null } })
    if (!found.project) return
    // 이미 시작된 구버전 호출에는 처음 전송한 세션 해시를 유지한다.
    const res = await send(config, { session: found.call ?? session, role: event.agent_type, status, project: found.project })
    note({ sent: { ...sent, result: res.status } })
  } catch (error) {
    note({ sent: { ...sent, result: String(error?.name ?? 'error') } })
  }
}

main().catch(() => {}).finally(() => process.exit(0))
