// node --test hooks/test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPORT = fileURLToPath(new URL('report.mjs', import.meta.url))
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'larva-hq-'))

/** 받은 요청을 모으는 가짜 수집 서버 */
async function withServer(run) {
  const got = []
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      got.push({ key: req.headers['x-ingest-key'], body: JSON.parse(body) })
      res.writeHead(201).end()
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await run(`http://127.0.0.1:${server.address().port}/ingest`)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
  return got
}

function setup() {
  const home = temp()
  const work = path.join(temp(), 'secret-client-app')
  fs.mkdirSync(path.join(work, 'src'), { recursive: true })
  const config = (url, projects = {}) => fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'k', projects }))
  const hook = (event) => {
    const base = { session_id: 's1', agent_id: 'a1', agent_type: 'implementer', cwd: path.join(work, 'src'), tool_input: { command: 'cat /etc/passwd' } }
    return raw(JSON.stringify({ ...base, ...event }), home)
  }
  return { home, work, config, hook }
}

/** 훅을 한 번 돌리고, 조용히 0으로 끝났는지 확인한다. */
function raw(input, home) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [REPORT], { env: { ...process.env, LARVA_HQ_HOME: home } })
    let out = ''
    child.stdout.on('data', (chunk) => (out += chunk))
    child.stderr.on('data', (chunk) => (out += chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      try {
        assert.deepEqual([code, out], [0, ''])
        resolve()
      } catch (error) {
        reject(error)
      }
    })
    child.stdin.end(input)
  })
}

test('한 역할의 흐름에서 역할, 상태, 별칭, 해시만 보낸다', async () => {
  const { work, config, hook } = setup()
  const got = await withServer(async (url) => {
    config(url, { [work]: 'client-app' })
    for (const name of ['SubagentStart', 'PostToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUse', 'SubagentStop']) {
      await hook({ hook_event_name: name })
    }
  })
  assert.deepEqual(got.map((one) => one.body.status), ['working', 'waiting', 'working', 'done'])
  for (const { key, body } of got) {
    assert.equal(key, 'k')
    assert.deepEqual(Object.keys(body).sort(), ['project', 'role', 'session', 'status'])
    assert.deepEqual([body.role, body.project], ['implementer', 'client-app'])
    assert.match(body.session, /^[0-9a-f]{32}$/)
    assert.ok(!JSON.stringify(body).includes('secret'))
  }
})

test('가장 깊이 일치하는 폴더의 별칭을 쓰고, 이름만 비슷한 폴더는 일치로 보지 않는다', async () => {
  const { work, config, hook } = setup()
  const got = await withServer(async (url) => {
    config(url, { [path.dirname(work)]: 'outer', [work]: 'inner', [path.join(work, 'sr')]: 'prefix-only' })
    await hook({ hook_event_name: 'SubagentStart' })
    await hook({ hook_event_name: 'SubagentStart', cwd: path.dirname(work) })
  })
  assert.deepEqual(got.map((one) => one.body.project), ['inner', 'outer'])
})

test('검수 역할은 review로 보내고, 같은 역할을 병렬로 부르면 따로 센다', async () => {
  const { config, hook } = setup()
  const got = await withServer(async (url) => {
    config(url)
    await hook({ hook_event_name: 'SubagentStart', agent_type: 'verifier' })
    await hook({ hook_event_name: 'SubagentStart', agent_type: 'verifier', agent_id: 'a2' })
  })
  const [first, second] = got.map((one) => one.body)
  assert.deepEqual([first.status, first.project], ['review', '비공개 프로젝트'])
  assert.notEqual(first.session, second.session)
})

test('메인 세션과 여섯 역할 밖의 에이전트는 보내지 않는다', async () => {
  const { config, hook } = setup()
  const got = await withServer(async (url) => {
    config(url)
    await hook({ hook_event_name: 'PermissionRequest', agent_type: null, agent_id: null })
    await hook({ hook_event_name: 'SubagentStart', agent_type: 'explorer' })
    await hook({ hook_event_name: 'Stop' })
  })
  assert.deepEqual(got, [])
})

test('설정이 없거나 서버에 닿지 않거나 입력이 깨져도 조용히 0으로 끝난다', async () => {
  const { config, hook } = setup()
  await hook({ hook_event_name: 'SubagentStart' })
  config('http://127.0.0.1:9/ingest')
  await hook({ hook_event_name: 'SubagentStart' })
  await raw('not json', temp())
})

test('설치는 다른 훅을 남기고, 다시 실행하면 키만 바꾼다', async () => {
  const root = temp()
  process.env.LARVA_HQ_HOME = path.join(root, 'hq')
  process.env.CODEX_HOME = path.join(root, 'codex')
  const { installScript, installConfig, installAliases, register, nodeCommand } = await import('./install-codex.mjs')
  assert.equal(nodeCommand('win32'), 'node')
  assert.equal(nodeCommand('darwin'), `"${process.execPath}"`)
  const file = path.join(root, 'codex', 'hooks.json')
  const read = (name) => JSON.parse(fs.readFileSync(name, 'utf8'))
  const mine = { hooks: [{ type: 'command', command: 'echo mine' }] }
  const python = { hooks: [{ type: 'command', command: `python3 "${path.join(root, 'hq', 'report.py')}"` }] }
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(file, JSON.stringify({ hooks: { PostToolUse: [mine, python], SubagentStart: [python] } }))

  let script, config
  for (let i = 0; i < 2; i++) {
    script = installScript()
    ;[config] = await installConfig(async () => 'secret-key')
    register(script)
  }
  const hooks = read(file).hooks
  assert.deepEqual(Object.keys(hooks).sort(), ['PermissionRequest', 'PostToolUse', 'SubagentStart', 'SubagentStop'])
  assert.deepEqual(Object.keys(hooks).sort().map((event) => hooks[event].length), [1, 2, 1, 1])
  assert.deepEqual(hooks.PostToolUse[0], mine)
  assert.equal(hooks.SubagentStart[0].matcher, undefined)
  assert.equal(hooks.SubagentStart[0].hooks[0].command, `${nodeCommand()} "${script}"`)
  if (process.platform !== 'win32') assert.equal(fs.statSync(config).mode & 0o777, 0o600)
  assert.equal(read(config).key, 'secret-key')

  // 같은 묶음에 든 다른 훅은 남긴다
  const data = read(file)
  data.hooks.SubagentStop[0].hooks.push(mine.hooks[0])
  fs.writeFileSync(file, JSON.stringify(data))
  register(script)
  assert.deepEqual(read(file).hooks.SubagentStop.map((group) => group.hooks.map((hook) => hook.command)), [['echo mine'], [`${nodeCommand()} "${script}"`]])

  const saved = { ...read(config), projects: { '~/work': 'work' } }
  fs.writeFileSync(config, JSON.stringify(saved))
  await installConfig(async () => '')
  assert.equal(read(config).key, 'secret-key')
  await installConfig(async () => 'rotated-key')
  assert.deepEqual(read(config), { ...saved, key: 'rotated-key' })

  // 없는 폴더와 경로 같은 별칭은 다시 묻고, 받은 것만 기존 별칭 옆에 적는다
  const project = path.join(root, 'my-app')
  fs.mkdirSync(project)
  const answers = [path.join(root, 'missing'), project, 'a/b', project, '', project + path.sep, '내 앱', '']
  const said = []
  assert.equal(await installAliases(async () => answers.shift(), (line) => said.push(line)), 2)
  assert.deepEqual(read(config), { ...saved, key: 'rotated-key', projects: { '~/work': 'work', [project]: '내 앱' } })
  assert.equal(said.length, 4)
  assert.equal(await installAliases(async () => ''), 0)

  // 같은 폴더를 ~/로 적은 옛 줄은 새 별칭으로 바꾸고, 상대 경로로 적은 줄은 남긴다
  const homeProject = path.join(os.homedir(), 'larva-hq-alias-test')
  fs.mkdirSync(homeProject, { recursive: true })
  try {
    fs.writeFileSync(config, JSON.stringify({ ...saved, projects: { '~/larva-hq-alias-test': 'old', '~/work': 'work', [path.relative(process.cwd(), homeProject)]: 'relative' } }))
    const again = [homeProject, 'new', '']
    await installAliases(async () => again.shift(), () => {})
    assert.deepEqual(read(config).projects, { '~/work': 'work', [path.relative(process.cwd(), homeProject)]: 'relative', [homeProject]: 'new' })
  } finally {
    fs.rmdirSync(homeProject)
  }

  await assert.rejects(async () => {
    process.env.LARVA_HQ_HOME = path.join(root, 'empty')
    installScript()
    await installConfig(async () => ' ')
  })
})

test('진단 기록은 역할 이름과 상태만 내 기기에 남긴다', async () => {
  const { home, config, hook } = setup()
  const last = () => JSON.parse(fs.readFileSync(path.join(home, 'last.json'), 'utf8'))
  await withServer(async (url) => {
    config(url)
    await hook({ hook_event_name: 'SubagentStart' })
    await hook({ hook_event_name: 'SubagentStart', agent_type: 'default' })
    await hook({ hook_event_name: 'PostToolUse', agent_type: null, agent_id: null })
  })
  const text = fs.readFileSync(path.join(home, 'last.json'), 'utf8')
  assert.ok(!text.includes('secret') && !text.includes('passwd') && !text.includes('s1'))
  assert.deepEqual([last().hook.event, last().agent.agent_type, last().agent.event], ['PostToolUse', 'default', 'SubagentStart'])
  assert.deepEqual([last().sent.role, last().sent.status, last().sent.result], ['implementer', 'working', 201])
  config('http://127.0.0.1:9/ingest')
  await hook({ hook_event_name: 'SubagentStop' })
  assert.deepEqual([last().sent.status, typeof last().sent.result], ['done', 'string'])
})

test('점검은 키 불일치, 훅 누락, 역할 파일 누락, 역할 이름 불일치를 짚고 기록을 남기지 않는다', async () => {
  const { diagnose } = await import('./doctor.mjs')
  const { register } = await import('./install-codex.mjs')
  const root = temp()
  const [home, codex, cwd] = ['hq', 'codex', 'work'].map((name) => path.join(root, name))
  for (const dir of [home, codex, cwd]) fs.mkdirSync(dir)
  const bodies = []
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      bodies.push(body)
      res.writeHead(req.headers['x-ingest-key'] === 'right' ? 400 : 401).end()
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/ingest`
  const bad = async () => (await diagnose({ home, codex, cwd })).filter((one) => one.ok === false).map((one) => one.text)
  try {
    assert.equal((await bad()).length, 4)
    fs.writeFileSync(path.join(home, 'report.mjs'), '')
    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'wrong', projects: {} }))
    const found = await bad()
    assert.equal(found.length, 3)
    assert.ok(found[0].includes('INGEST_KEY') && !found.join().includes('wrong'))

    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'right', projects: {} }))
    process.env.CODEX_HOME = codex
    register(path.join(home, 'report.mjs'))
    fs.mkdirSync(path.join(cwd, '.codex', 'agents'), { recursive: true })
    for (const role of ['analyst', 'architect', 'designer', 'implementer', 'verifier', 'reviewer']) fs.writeFileSync(path.join(cwd, '.codex', 'agents', `${role}.toml`), '')
    assert.deepEqual(await bad(), [])

    const at = new Date().toISOString()
    fs.writeFileSync(path.join(home, 'last.json'), JSON.stringify({ hook: { at, event: 'SubagentStart' }, agent: { at, event: 'SubagentStart', agent_type: 'default' } }))
    const [only] = await bad()
    assert.ok(only.includes('default') && only.includes('agent_type'))
    assert.ok(bodies.every((body) => body === '{}'))
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
