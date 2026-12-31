#!/usr/bin/env node
// Larva HQ 훅을 Codex 사용자 설정(~/.codex/hooks.json)에 등록한다. 여러 번 실행해도 된다.
//
// 사용: node hooks/install-codex.mjs [--owner | --no-owner]
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import { accountParts, fingerprint } from './project.mjs'
import { OWNER_EVENTS, STAFF_EVENTS, reportsTo } from './events.mjs'

const INGEST = 'https://wiyjolrsxeenmsutdbxl.supabase.co/functions/v1/ingest'
const home = () => process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')
const codex = () => process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

export function installScript() {
  fs.mkdirSync(home(), { recursive: true })
  // report.mjs와 doctor.mjs는 같은 폴더의 project.mjs를 불러 쓴다. doctor.mjs는 어느 폴더에서든 점검하려고 함께 둔다
  for (const name of ['events.mjs', 'project.mjs', 'report.mjs', 'doctor.mjs']) fs.copyFileSync(fileURLToPath(new URL(name, import.meta.url)), path.join(home(), name))
  return path.join(home(), 'report.mjs')
}

/** 설정 파일을 만든다. 이미 있으면 나머지는 두고, 새 키를 입력했을 때만 키를 바꾼다. */
export async function installConfig(ask) {
  const file = path.join(home(), 'config.json')
  if (fs.existsSync(file)) {
    const key = (await ask('수집 키(INGEST_KEY, 그대로 두려면 Enter): ')).trim()
    if (key) save(file, { ...JSON.parse(fs.readFileSync(file, 'utf8')), key })
    return [file, key ? '키를 바꿈' : '기존 것 유지']
  }
  const key = (await ask('수집 키(INGEST_KEY): ')).trim()
  if (!key) throw new Error('수집 키가 비어 있어 중단합니다.')
  fs.writeFileSync(file, '', { mode: 0o600 })
  save(file, { url: INGEST, key })
  return [file, '새로 만듦']
}

/**
 * 프로젝트 ID를 만드는 키를 정한다. 수집 키와 따로 두어, 수집 키를 바꿔도 프로젝트 ID가 그대로다.
 * 기기마다 같은 값을 넣어야 같은 저장소가 한 프로젝트로 보인다. 키의 지문과 한 일을 돌려준다.
 */
export async function installProjectKey(ask) {
  const file = path.join(home(), 'config.json')
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  const typed = (await ask(data.projectKey ? '프로젝트용 키 (그대로 두려면 Enter): ' : '프로젝트용 키 (다른 기기에서 쓰는 값을 붙여 넣기. 처음이면 Enter로 새로 만듦): ')).trim()
  const projectKey = typed || data.projectKey || randomBytes(32).toString('hex')
  if (projectKey !== data.projectKey) save(file, { ...data, projectKey })
  return [fingerprint(projectKey), typed ? '입력한 값으로 바꿈' : data.projectKey ? '기존 것 유지' : '새로 만듦']
}

const absolute = (folder) => path.resolve(folder.replace(/^~(?=[/\\]|$)/, os.homedir()))
const sameFolder = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

/** 질문을 되풀이해 설정의 목록 하나에 더한다. Enter를 누르면 끝난다. 이미 있던 것은 두고, 더한 수를 돌려준다. */
async function addTo(field, prompt, parse, same, ask, say) {
  const file = path.join(home(), 'config.json')
  let count = 0
  for (;;) {
    const typed = (await ask(prompt)).trim()
    if (!typed) return count
    const [value, problem] = parse(typed)
    if (problem) {
      say(problem)
      continue
    }
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    const list = [data[field]].flat().filter((one) => typeof one === 'string' && one)
    if (list.some((one) => same(one, value))) {
      say(`이미 있습니다: ${value}`)
      continue
    }
    save(file, { ...data, [field]: [...list, value] })
    say(`더함: ${value}`)
    count += 1
  }
}

const folder = (typed) => {
  const full = absolute(typed)
  return fs.existsSync(full) && fs.statSync(full).isDirectory() ? [full] : [null, `폴더가 없습니다: ${full}`]
}
const sameTyped = (a, b) => typeof a === 'string' && sameFolder(absolute(a), b)

/** 회사 폴더. 이 안의 작업은 Git을 읽지 않고 모두 "비공개 프로젝트" 하나로 보낸다. 다른 규칙보다 먼저 본다. */
export const installCompany = (ask, say = console.log) => addTo('company', '회사 작업 폴더 (없으면 Enter): ', folder, sameTyped, ask, say)

/** 프로젝트를 따로 구분해 보일 내 GitHub·GitLab 계정이나 그룹. 여기에 없는 원격 저장소는 보내지 않는다. */
export const installAccounts = (ask, say = console.log) =>
  addTo(
    'accounts',
    '내 계정이나 그룹 (예: github.com/codinglarva, 없으면 Enter): ',
    (typed) => {
      const parts = accountParts(typed)
      return parts ? [parts.join('/')] : [null, 'github.com/계정 또는 gitlab.com/그룹 형태로 적습니다.']
    },
    (a, b) => accountParts(a)?.join('/') === b,
    ask,
    say,
  )

/** 원격 저장소가 없는 프로젝트도 보일 개인 작업 폴더. 이 밖의 원격 없는 폴더는 보내지 않는다. */
export const installPersonal = (ask, say = console.log) => addTo('personal', '원격 저장소 없이 작업하는 개인 폴더 (없으면 Enter): ', folder, sameTyped, ask, say)

/** 훅에 적을 Node 실행 명령. 훅이 도는 셸의 PATH에 node가 없을 수 있어 전체 경로를 적는다.
 * Windows는 Codex가 훅을 cmd나 PowerShell로 돌리는데, PowerShell은 따옴표로 시작하는 명령을 실행하지 못해 이름만 적는다. */
export const nodeCommand = (platform = process.platform) => (platform === 'win32' ? 'node' : `"${process.execPath}"`)

/** 기존 훅은 그대로 두고 Larva HQ 훅만 넣거나 바꾼다. */
export function register(script, owner = false) {
  const file = path.join(codex(), 'hooks.json')
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  data.hooks ??= {}
  const command = `${nodeCommand()} "${script}"`
  // 예전 Python 훅(report.py)도 함께 치운다
  const scripts = [script, path.join(home(), 'report.py')]
  const ours = (hook) => scripts.some((one) => reportsTo(hook, one))
  for (const event of [...STAFF_EVENTS, ...OWNER_EVENTS]) {
    const groups = []
    for (const old of data.hooks[event] ?? []) {
      const rest = (old.hooks ?? []).filter((hook) => !ours(hook))
      if (rest.length === (old.hooks ?? []).length) groups.push(old)
      else if (rest.length) groups.push({ ...old, hooks: rest })
    }
    if (STAFF_EVENTS.includes(event) || owner) {
      // Codex의 Interrupt 명령은 최대 3초까지 허용된다.
      groups.push({ hooks: [{ type: 'command', command, async: true, timeout: event === 'Interrupt' ? 3 : 5 }] })
    }
    if (groups.length) data.hooks[event] = groups
    else delete data.hooks[event]
  }
  fs.mkdirSync(codex(), { recursive: true })
  save(file, data)
  return file
}

/** 한 줄씩 입력받는 함수를 만든다. hidden이면 입력한 글자를 화면에 보이지 않게 한다.
 * 키가 위쪽 화살표로 다시 나오지 않게 입력 기록을 남기지 않는다.
 * 줄을 차례로 꺼내 쓰므로 입력을 파이프로 넣어도 다음 질문의 답을 잃지 않는다. */
function reader() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY, historySize: 0 })
  const lines = rl[Symbol.asyncIterator]()
  const echo = rl._writeToOutput
  const ask = async (prompt, hidden = false) => {
    process.stdout.write(prompt)
    if (hidden) rl._writeToOutput = () => {}
    const { value } = await lines.next()
    rl._writeToOutput = echo
    if (hidden) process.stdout.write('\n')
    return value ?? ''
  }
  return { ask, close: () => rl.close() }
}

async function main() {
  const options = process.argv.slice(2)
  if (options.length > 1 || options.some((o) => o !== '--owner' && o !== '--no-owner')) {
    throw new Error('사용법: node hooks/install-codex.mjs [--owner | --no-owner]')
  }
  const config = path.join(home(), 'config.json')
  const existing = fs.existsSync(config)
  if (!existing && options[0] === '--no-owner') {
    console.log('사장님 훅이 설치되어 있지 않습니다.')
    return
  }
  const script = installScript()
  console.log(`훅 스크립트: ${script}`)
  if (!existing || !options.length) {
    const { ask, close } = reader()
    try {
      const [, change] = await installConfig((prompt) => ask(prompt, true))
      console.log(`설정 파일: ${config} (${change})`)
      const [print, made] = await installProjectKey((prompt) => ask(prompt, true))
      console.log(`프로젝트용 키: ${made} (지문 ${print}). 다른 기기에는 ${config}의 projectKey 값을 그대로 넣으세요.`)
      await installCompany(ask)
      await installAccounts(ask)
      await installPersonal(ask)
    } finally {
      close()
    }
  }
  const data = JSON.parse(fs.readFileSync(config, 'utf8'))
  if (options.length) {
    data.owner = options[0] === '--owner'
    if (data.owner && (!data.key || !data.url || !data.projectKey)) {
      throw new Error('수집 설정이나 프로젝트용 키가 없습니다. 먼저 node hooks/install-codex.mjs 를 실행하세요.')
    }
    save(config, data)
  }
  const hooks = register(script, data.owner === true)
  console.log(`Codex 훅 등록: ${hooks}`)
  console.log(data.owner === true
    ? '사장님 훅 켜짐. 허용된 폴더에서 대화 시작·Guide·종료 시각과 턴별 익명 ID가 공개됩니다. 대화 내용과 프로젝트 정보는 보내지 않습니다.'
    : '사장님 훅 꺼짐. 켜려면 node hooks/install-codex.mjs --owner 를 실행하세요.')
  const count = (field) => (Array.isArray(data[field]) ? data[field].length : 0)
  console.log(`회사 폴더 ${count('company')}개, 계정 ${count('accounts')}개, 개인 폴더 ${count('personal')}개. 어디에도 해당하지 않는 폴더의 작업은 보내지 않습니다.`)
  if (data.projects && Object.keys(data.projects).length) console.log('예전에 적은 폴더별 별칭(projects)은 더 쓰지 않습니다. 이름은 src/data/projectNames.ts에 적습니다.')
  console.log(`분류 확인: 프로젝트 폴더에서 node "${path.join(home(), 'doctor.mjs')}" --local`)
  console.log('다음: Codex에서 /hooks 로 새 훅을 신뢰하세요.')
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
