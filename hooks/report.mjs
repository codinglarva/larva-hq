#!/usr/bin/env node
// 에이전트 훅 입력에서 역할과 상태만 골라 Larva HQ 수집 함수로 보낸다.
//
// Codex와 Claude Code의 훅이 stdin으로 주는 JSON을 읽는다. 프롬프트, 경로, 파일 이름은 보내지 않는다.
// 프로젝트는 project.mjs가 내 기기에서 가려 익명 ID나 "비공개 프로젝트"로만 보낸다.
// 어떤 경우에도 출력 없이 0으로 끝나 에이전트 세션을 막지 않는다.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ROLES = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']
const REVIEWING = ['verifier', 'reviewer']
const HOME = process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')

/** 부모 세션 ID와 에이전트 ID의 해시. 같은 역할을 동시에 여러 번 불러도 따로 센다. */
function sessionHash(event) {
  return createHash('sha256').update(`${event.session_id ?? ''}:${event.agent_id}`).digest('hex').slice(0, 32)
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
      fs.mkdirSync(path.dirname(waiting), { recursive: true })
      fs.writeFileSync(waiting, '')
      return 'waiting'
    case 'PostToolUse':
      if (!fs.existsSync(waiting)) return null
      fs.rmSync(waiting, { force: true })
      return active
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
  try {
    const kept = event === 'SubagentStart' ? null : JSON.parse(fs.readFileSync(file, 'utf8'))
    const fine = kept?.project == null || kept.project === '비공개 프로젝트' || /^(gh|gl|lo)1_[0-9a-f]{32}$/.test(kept.project)
    if (now.kind !== 'company' && typeof kept?.kind === 'string' && fine) found = { kind: kept.kind, project: kept.project ?? null, reason: kept.reason }
  } catch {}
  try {
    if (event === 'SubagentStop') fs.rmSync(file, { force: true })
    else {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, JSON.stringify(found), { mode: 0o600 })
    }
  } catch {}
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

async function main() {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'))
  if (!event) return
  const at = new Date().toISOString()
  const name = typeof event.hook_event_name === 'string' ? event.hook_event_name.slice(0, 40) : null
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
    // 진단 기록에는 분류 이름과 제외 사유만 남긴다. ID, 경로, 원격 주소는 적지 않는다.
    note({ project: { at, kind: found.kind, reason: found.reason ?? null } })
    if (!found.project) return
    const res = await fetch(config.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ingest-key': config.key },
      body: JSON.stringify({ session, role: event.agent_type, status, project: found.project }),
      signal: AbortSignal.timeout(3000),
    })
    note({ sent: { ...sent, result: res.status } })
  } catch (error) {
    note({ sent: { ...sent, result: String(error?.name ?? 'error') } })
  }
}

main().catch(() => {}).finally(() => process.exit(0))
