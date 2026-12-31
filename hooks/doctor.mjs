#!/usr/bin/env node
// Larva HQ 훅이 왜 사옥에 안 나오는지 단계별로 점검한다. 기록을 남기지 않고, 수집 키를 출력하지 않는다.
//
// 사용: node hooks/doctor.mjs          전체 점검
//       node hooks/doctor.mjs --local  외부 통신 없이 지금 폴더가 어떻게 분류되는지만 본다
// 설치하면 설정 폴더(~/.config/larva-hq)에도 복사되어 다른 프로젝트 폴더에서 그 경로로 실행한다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { classify, fingerprint } from './project.mjs'
import { OWNER_EVENTS, STAFF_EVENTS, reportsTo } from './events.mjs'

const ROLES = ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']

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

const SKIP_TEXT = {
  'no-cwd': '작업 폴더를 알 수 없음',
  'no-key': '프로젝트용 키가 없음. node hooks/install-codex.mjs 를 실행하세요',
  'git-error': 'Git 저장소 설정을 읽지 못했거나 실제 원격을 알 수 없음 (깨진 설정, include, 주소 바꿔 쓰기(insteadOf), 워크트리 전용 설정의 원격). 원격이 없는 프로젝트로 넘기지 않고 보내지 않습니다',
  unsupported: 'origin이 없고 다른 원격만 있거나, origin이 GitHub나 GitLab 주소가 아님 (자체 구축 Git, SSH 별칭 호스트, 로컬 경로 등)',
  'not-allowed': 'origin의 계정이나 그룹이 허용 목록(accounts)에 없음',
  outside: '원격 저장소가 없고 개인 작업 폴더(personal) 밖임',
}

/** 지금 폴더가 어떻게 분류되는지. 경로와 원격 주소는 적지 않는다. ID는 이름표에 적을 때 쓴다. */
export function describe(cwd, config) {
  const found = classify(cwd, config)
  if (found.kind === 'company') return '이 폴더: 회사 폴더 → "비공개 프로젝트"로 보냄 (Git을 읽지 않음)'
  if (found.kind === 'git') return `이 폴더: 허용한 계정의 원격 저장소 → ${found.project}`
  if (found.kind === 'local') return `이 폴더: 개인 로컬 프로젝트 → ${found.project} (이 기기에서만 같은 ID)`
  return `이 폴더: 보내지 않음. ${SKIP_TEXT[found.reason] ?? found.reason}`
}

/** 점검 결과 목록. ok가 null이면 참고 사항이다. local이면 외부와 통신하지 않는다. */
export async function diagnose({ home, codex, cwd, now = Date.now(), local = false }) {
  const out = []
  const add = (ok, text) => out.push({ ok, text })

  const major = Number(process.versions.node.split('.')[0])
  add(major >= 18, `Node.js ${process.versions.node}${major >= 18 ? '' : ' (18 이상이 필요)'}`)

  const scripts = ['report.mjs', 'project.mjs', 'events.mjs'].every((name) => fs.existsSync(path.join(home, name)))
  add(scripts, `훅 스크립트 ${path.join(home, 'report.mjs')}${scripts ? '' : ' 또는 함께 설치하는 파일이 없음. node hooks/install-codex.mjs 를 실행하세요'}`)

  const config = read(path.join(home, 'config.json'))
  if (!config) add(false, `설정 파일 ${path.join(home, 'config.json')} 이 없거나 JSON이 아님. node hooks/install-codex.mjs 를 실행하세요`)
  else {
    const count = (field) => [config[field]].flat().filter((one) => typeof one === 'string' && one).length
    const ready = typeof config.key === 'string' && config.key && typeof config.url === 'string'
    add(!!ready, ready ? `설정 파일 (회사 폴더 ${count('company')}개, 계정 ${count('accounts')}개, 개인 폴더 ${count('personal')}개)` : '설정 파일에 수집 주소나 수집 키가 없음')
    if (ready && !local) add(...(await checkKey(config)))
    const key = typeof config.projectKey === 'string' && config.projectKey
    add(!!key, key ? `프로젝트용 키 지문 ${fingerprint(key)} (기기마다 같아야 같은 저장소가 한 프로젝트로 보임)` : '프로젝트용 키가 없음. node hooks/install-codex.mjs 를 실행하세요')
    add(null, describe(cwd, config))
  }

  const hooks = read(path.join(codex, 'hooks.json'))?.hooks ?? {}
  const script = path.join(home, 'report.mjs')
  const registered = (name) => (hooks[name] ?? []).some((group) => group.hooks?.some((hook) => reportsTo(hook, script)))
  const missing = STAFF_EVENTS.filter((event) => !registered(event))
  add(missing.length === 0, missing.length ? `Codex 직원 훅 등록 누락: ${missing.join(', ')}` : `Codex 직원 훅 4개 등록됨 (${path.join(codex, 'hooks.json')})`)
  const owner = config?.owner === true
  if (owner) {
    const absent = OWNER_EVENTS.filter((event) => !registered(event))
    add(!absent.length, absent.length ? `사장님 훅 등록 누락: ${absent.join(', ')}. node hooks/install-codex.mjs --owner 를 실행하세요` : '사장님 훅 3개 등록됨')
  } else add(null, '사장님 훅 꺼짐. 켜려면 node hooks/install-codex.mjs --owner 를 실행하세요')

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
  if (owner) {
    const sent = read(path.join(home, 'last-owner.json'))
    if (!sent) add(null, '사장님 훅 기록 없음. /hooks 에서 UserPromptSubmit, Stop, Interrupt를 신뢰한 뒤 새 대화에서 확인하세요')
    else if (sent.reason) add(null, `마지막 사장님 동작은 보내지 않음 (${ago(sent.at)}): ${SKIP_TEXT[sent.reason] ?? sent.reason}`)
    else add(sent.result === 201, `마지막 사장님 전송: ${sent.event} ${sent.status} → ${sent.result} (${ago(sent.at)})`)
  }
  if (!last.hook) add(null, 'Codex가 직원 훅을 실행한 기록이 아직 없음. /hooks 에서 직원 훅 4개를 신뢰했는지, 설치 뒤 Codex를 새로 열었는지 확인하세요')
  else {
    add(null, `마지막 훅 실행: ${ago(last.hook.at)} (${last.hook.event})`)
    if (!last.agent) add(null, '역할(하위 에이전트)에서 온 훅은 아직 없음')
    else {
      const known = ROLES.includes(last.agent.agent_type)
      add(known ? null : false, `마지막으로 받은 역할 이름: ${last.agent.agent_type ?? '없음'} (${ago(last.agent.at)})${known ? '' : '. 6개 역할이 아니라 보내지 않았습니다. 하네스가 agent_type을 지정해 부르는지 확인하세요'}`)
    }
    if (last.project?.kind === 'skip') add(null, `마지막 역할 호출은 보내지 않음 (${ago(last.project.at)}): ${SKIP_TEXT[last.project.reason] ?? last.project.reason}`)
    else if (last.sent) add(last.sent.result === 201, `마지막 전송: ${last.sent.role} ${last.sent.status} → ${last.sent.result} (${ago(last.sent.at)})`)
  }
  return out
}

async function main() {
  const home = process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')
  const codex = process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
  const local = process.argv.includes('--local')
  // 링크로 들어온 폴더면 셸이 아는 경로(PWD)로 가려, 훅이 받는 경로와 같은 결과를 낸다
  const same = (a, b) => {
    try {
      return fs.realpathSync(a) === fs.realpathSync(b)
    } catch {
      return false
    }
  }
  const cwd = process.env.PWD && same(process.env.PWD, process.cwd()) ? process.env.PWD : process.cwd()
  const out = await diagnose({ home, codex, cwd, local })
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
