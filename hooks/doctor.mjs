#!/usr/bin/env node
// Larva HQ 훅이 왜 사옥에 안 나오는지 단계별로 점검한다. 기록을 남기지 않고, 수집 키를 출력하지 않는다.
//
// 사용: node hooks/doctor.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROLES = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']
const EVENTS = ['SubagentStart', 'SubagentStop', 'PermissionRequest', 'PostToolUse']

const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** 수집 함수는 키를 먼저 보고 본문을 나중에 본다. 빈 본문을 보내면 키가 맞을 때 400이 오고 기록은 남지 않는다. */
async function checkKey(config) {
  try {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ingest-key': config.key },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    })
    if (res.status === 400) return [true, '수집 키가 Supabase의 INGEST_KEY와 일치']
    if (res.status === 401) return [false, '수집 키가 Supabase의 INGEST_KEY와 다름. Supabase 값을 확인하고 node hooks/install-codex.mjs 를 다시 실행하세요']
    return [false, `수집 함수가 예상 밖 응답(${res.status})을 줌`]
  } catch (error) {
    return [false, `수집 함수에 연결하지 못함 (${error?.name ?? 'error'}). 네트워크나 프록시를 확인하세요`]
  }
}

/** 점검 결과 목록. ok가 null이면 참고 사항이다. */
export async function diagnose({ home, codex, cwd, now = Date.now() }) {
  const out = []
  const add = (ok, text) => out.push({ ok, text })

  const major = Number(process.versions.node.split('.')[0])
  add(major >= 18, `Node.js ${process.versions.node}${major >= 18 ? '' : ' (18 이상이 필요)'}`)

  add(fs.existsSync(path.join(home, 'report.mjs')), `훅 스크립트 ${path.join(home, 'report.mjs')}`)

  const config = read(path.join(home, 'config.json'))
  if (!config) add(false, `설정 파일 ${path.join(home, 'config.json')} 이 없거나 JSON이 아님. node hooks/install-codex.mjs 를 실행하세요`)
  else if (typeof config.key !== 'string' || !config.key || typeof config.url !== 'string') add(false, '설정 파일에 수집 주소나 수집 키가 없음')
  else {
    add(true, `설정 파일 (공개 별칭 ${Object.keys(config.projects ?? {}).length}개)`)
    add(...(await checkKey(config)))
  }

  const hooks = read(path.join(codex, 'hooks.json'))?.hooks ?? {}
  const missing = EVENTS.filter((event) => !JSON.stringify(hooks[event] ?? []).includes('report.mjs'))
  add(missing.length === 0, missing.length ? `Codex 훅 등록 누락: ${missing.join(', ')}` : `Codex 훅 4개 등록됨 (${path.join(codex, 'hooks.json')})`)

  const dirs = [path.join(codex, 'agents'), path.join(cwd, '.codex', 'agents')]
  const found = ROLES.filter((role) => dirs.some((dir) => fs.existsSync(path.join(dir, `${role}.toml`))))
  add(
    found.length === ROLES.length,
    found.length === ROLES.length
      ? '역할 파일 6개 있음'
      : `역할 파일 ${found.length}/6 (${dirs.join(' 또는 ')}). 없으면 Codex가 agent_type을 고를 수 없어 사옥에 나오지 않습니다`,
  )

  const last = read(path.join(home, 'last.json')) ?? {}
  const ago = (at) => {
    const min = Math.round((now - Date.parse(at)) / 60000)
    return Number.isFinite(min) ? `${min}분 전` : '시각 미상'
  }
  if (!last.hook) add(null, 'Codex가 훅을 실행한 기록이 아직 없음. /hooks 에서 훅 4개를 신뢰했는지, 설치 뒤 Codex를 새로 열었는지 확인하세요')
  else {
    add(null, `마지막 훅 실행: ${ago(last.hook.at)} (${last.hook.event})`)
    if (!last.agent) add(null, '역할(하위 에이전트)에서 온 훅은 아직 없음')
    else {
      const known = ROLES.includes(last.agent.agent_type)
      add(known ? null : false, `마지막으로 받은 역할 이름: ${last.agent.agent_type ?? '없음'} (${ago(last.agent.at)})${known ? '' : '. 6개 역할이 아니라 보내지 않았습니다. 하네스가 agent_type을 지정해 부르는지 확인하세요'}`)
    }
    if (last.sent) add(last.sent.result === 201, `마지막 전송: ${last.sent.role} ${last.sent.status} → ${last.sent.result} (${ago(last.sent.at)})`)
  }
  return out
}

async function main() {
  const home = process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')
  const codex = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
  const out = await diagnose({ home, codex, cwd: process.cwd() })
  for (const { ok, text } of out) console.log(`${ok === null ? '[참고]' : ok ? '[정상]' : '[문제]'} ${text}`)
  const bad = out.filter((one) => one.ok === false).length
  const ran = fs.existsSync(path.join(home, 'last.json'))
  console.log(
    bad
      ? `\n문제 ${bad}건을 위에서부터 해결하세요.`
      : ran
        ? '\n설정에는 문제가 없습니다. Codex에서 역할을 부르면 사옥에 나옵니다.'
        : '\n설정 파일에는 문제가 없지만 Codex가 훅을 실행하는지는 아직 확인되지 않았습니다. 위 [참고]를 확인한 뒤 Codex에서 역할을 한 번 부르고 다시 점검하세요.',
  )
  process.exit(bad ? 1 : 0)
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main()
