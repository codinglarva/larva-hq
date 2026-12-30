#!/usr/bin/env node
// Larva HQ 훅을 Codex 사용자 설정(~/.codex/hooks.json)에 등록한다. 여러 번 실행해도 된다.
//
// 사용: node hooks/install-codex.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const INGEST = 'https://wiyjolrsxeenmsutdbxl.supabase.co/functions/v1/ingest'
// 역할은 스크립트가 거른다. 여기서 거르면 여섯 역할 밖의 이름으로 불린 것을 점검(doctor)이 알 수 없다.
const EVENTS = ['SubagentStart', 'SubagentStop', 'PermissionRequest', 'PostToolUse']

const home = () => process.env.LARVA_HQ_HOME || path.join(os.homedir(), '.config', 'larva-hq')
const codex = () => process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')

export function installScript() {
  fs.mkdirSync(home(), { recursive: true })
  const target = path.join(home(), 'report.mjs')
  fs.copyFileSync(fileURLToPath(new URL('report.mjs', import.meta.url)), target)
  return target
}

/** 설정 파일을 만든다. 이미 있으면 별칭은 두고, 새 키를 입력했을 때만 키를 바꾼다. */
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
  save(file, { url: INGEST, key, projects: {} })
  return [file, '새로 만듦']
}

/** 수집 함수가 받는 별칭 형식과 같다. 경로 구분자는 들어갈 수 없다. */
const ALIAS = /^[\p{L}\p{N} ._-]{1,40}$/u

const absolute = (folder) => path.resolve(folder.replace(/^~(?=[/\\]|$)/, os.homedir()))
/** 상대 경로로 적은 줄은 훅이 도는 폴더마다 뜻이 달라 같은 폴더로 보지 않는다. */
const fixed = (folder) => folder.startsWith('~') || path.isAbsolute(folder)
const sameFolder = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

/** 폴더와 공개 별칭을 물어 설정 파일에 적는다. 폴더에서 Enter를 누르면 끝난다. 적은 별칭 수를 돌려준다. */
export async function installAliases(ask, say = console.log) {
  const file = path.join(home(), 'config.json')
  let count = 0
  for (;;) {
    const typed = (await ask('사옥에 이름을 보일 프로젝트 폴더 (없으면 Enter): ')).trim()
    if (!typed) return count
    const folder = absolute(typed)
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
      say(`폴더가 없습니다: ${folder}`)
      continue
    }
    const base = path.basename(folder)
    const name = (await ask(`공개 별칭 (Enter: ${base}): `)).trim() || base
    if (!ALIAS.test(name)) {
      say('별칭은 글자, 숫자, 공백, 점, 밑줄, 붙임표로 40자까지 씁니다.')
      continue
    }
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    // 같은 폴더를 다르게 적은 옛 줄(~/ 등)이 남으면 훅이 옛 별칭을 계속 쓴다
    const others = Object.entries(data.projects ?? {}).filter(([key]) => !(fixed(key) && sameFolder(absolute(key), folder)))
    save(file, { ...data, projects: { ...Object.fromEntries(others), [folder]: name } })
    say(`${folder} → ${name}`)
    count += 1
  }
}

/** 훅에 적을 Node 실행 명령. 훅이 도는 셸의 PATH에 node가 없을 수 있어 전체 경로를 적는다.
 * Windows는 Codex가 훅을 cmd나 PowerShell로 돌리는데, PowerShell은 따옴표로 시작하는 명령을 실행하지 못해 이름만 적는다. */
export const nodeCommand = (platform = process.platform) => (platform === 'win32' ? 'node' : `"${process.execPath}"`)

/** 기존 훅은 그대로 두고 Larva HQ 훅만 넣거나 바꾼다. */
export function register(script) {
  const file = path.join(codex(), 'hooks.json')
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  data.hooks ??= {}
  const command = `${nodeCommand()} "${script}"`
  // 예전 Python 훅(report.py)도 함께 치운다
  const scripts = [script, path.join(home(), 'report.py')]
  const ours = (hook) => scripts.some((one) => String(hook.command ?? '').endsWith(`"${one}"`))
  for (const event of EVENTS) {
    const groups = []
    for (const old of data.hooks[event] ?? []) {
      const rest = (old.hooks ?? []).filter((hook) => !ours(hook))
      if (rest.length === (old.hooks ?? []).length) groups.push(old)
      else if (rest.length) groups.push({ ...old, hooks: rest })
    }
    data.hooks[event] = [...groups, { hooks: [{ type: 'command', command, async: true, timeout: 5 }] }]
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
  const script = installScript()
  const { ask, close } = reader()
  const [config, change] = await installConfig((prompt) => ask(prompt, true))
  const hooks = register(script)
  console.log(`훅 스크립트: ${script}`)
  console.log(`설정 파일: ${config} (${change})`)
  console.log(`Codex 훅 등록: ${hooks}`)
  const aliases = await installAliases(ask)
  close()
  console.log(`공개 별칭 ${aliases}개를 적었습니다. 적지 않은 폴더는 "비공개 프로젝트"로 나옵니다.`)
  console.log('다음: Codex에서 /hooks 로 새 훅을 신뢰하세요.')
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
