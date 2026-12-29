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
const ROLES = 'analyst|architect|designer|implementer|verifier|reviewer'
// 역할 이름으로 거르는 훅과, 도구 이름으로 걸러서 스크립트가 역할을 확인하는 훅
const EVENTS = { SubagentStart: ROLES, SubagentStop: ROLES, PermissionRequest: null, PostToolUse: null }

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
  for (const [event, matcher] of Object.entries(EVENTS)) {
    const groups = []
    for (const old of data.hooks[event] ?? []) {
      const rest = (old.hooks ?? []).filter((hook) => !ours(hook))
      if (rest.length === (old.hooks ?? []).length) groups.push(old)
      else if (rest.length) groups.push({ ...old, hooks: rest })
    }
    const group = { hooks: [{ type: 'command', command, async: true, timeout: 5 }] }
    if (matcher) group.matcher = matcher
    data.hooks[event] = [...groups, group]
  }
  fs.mkdirSync(codex(), { recursive: true })
  save(file, data)
  return file
}

/** 입력한 글자를 화면에 보이지 않게 받는다. */
function askHidden(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolve(answer)
    })
    rl._writeToOutput = () => {}
  })
}

async function main() {
  const script = installScript()
  const [config, change] = await installConfig(askHidden)
  const hooks = register(script)
  console.log(`훅 스크립트: ${script}`)
  console.log(`설정 파일: ${config} (${change})`)
  console.log(`Codex 훅 등록: ${hooks}`)
  console.log('다음: 설정 파일의 projects에 폴더와 공개 별칭을 적고, Codex에서 /hooks 로 새 훅을 신뢰하세요.')
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
