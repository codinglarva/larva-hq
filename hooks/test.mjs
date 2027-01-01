// node --test hooks/test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPORT = fileURLToPath(new URL('report.mjs', import.meta.url))
// macOS의 임시 폴더는 링크라서 실제 경로로 풀어 둔다
const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'larva-hq-')))
const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com', GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull } })
/** 원격 주소가 origin인 저장소를 만든다. origin이 없으면 git init만 한다. */
function repo(dir, origin) {
  fs.mkdirSync(dir, { recursive: true })
  git(dir, 'init', '-q', '-b', 'main')
  if (origin) git(dir, 'remote', 'add', 'origin', origin)
  return dir
}
const ID = /^(gh|gl|lo)1_[0-9a-f]{32}$/
// 임시 폴더 위에 .git이 있으면 모든 시험 폴더가 그 저장소 안으로 읽힌다
for (let dir = fs.realpathSync(os.tmpdir()); ; dir = path.dirname(dir)) {
  assert.ok(!fs.existsSync(path.join(dir, '.git')), `임시 폴더 위(${dir})에 .git이 있습니다. TMPDIR을 다른 곳으로 바꿔 실행하세요`)
  if (path.dirname(dir) === dir) break
}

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
  const config = (url, rules = { company: [work] }) => fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'k', projectKey: 'pk', ...rules }))
  const hook = (event) => {
    const base = { session_id: 's1', agent_id: 'a1', agent_type: 'implementer', cwd: path.join(work, 'src'), tool_input: { command: 'cat /etc/passwd' } }
    return raw(JSON.stringify({ ...base, ...event }), home)
  }
  return { home, work, config, hook }
}

/** 훅을 한 번 돌리고, 조용히 0으로 끝났는지 확인한다. */
function raw(input, home, script = REPORT) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { env: { ...process.env, LARVA_HQ_HOME: home } })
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

test('한 역할의 흐름에서 역할, 상태, 익명 프로젝트 ID, 호출 ID만 보낸다', async () => {
  const { work, config, hook } = setup()
  repo(work, 'https://token:x-oauth@github.com/Secret-Corp/Secret-Client-App.git')
  const got = await withServer(async (url) => {
    config(url, { accounts: ['github.com/secret-corp'] })
    for (const name of ['SubagentStart', 'PostToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUse', 'SubagentStop']) {
      await hook({ hook_event_name: name })
    }
  })
  assert.deepEqual(got.map((one) => one.body.status), ['working', 'waiting', 'working', 'done'])
  for (const { key, body } of got) {
    assert.equal(key, 'k')
    assert.deepEqual(Object.keys(body).sort(), ['project', 'role', 'session', 'status'])
    assert.equal(body.role, 'implementer')
    assert.match(body.project, /^gh1_[0-9a-f]{32}$/)
    assert.match(body.session, /^[0-9a-f]{32}$/)
    assert.ok(!/secret|token|oauth|github/i.test(JSON.stringify(body)))
  }
  assert.equal(new Set(got.map((one) => one.body.project)).size, 1)
  assert.equal(new Set(got.map((one) => one.body.session)).size, 1)
})

test('같은 에이전트를 다시 호출하면 새 ID를 쓰고 뒤늦은 도구 사용과 중복 종료는 버린다', async () => {
  const { config, hook } = setup()
  const got = await withServer(async (url) => {
    config(url)
    for (let i = 0; i < 2; i++) {
      for (const name of ['SubagentStart', 'SubagentStop', 'PostToolUse', 'PermissionRequest', 'SubagentStop']) {
        await hook({ hook_event_name: name })
      }
    }
  })
  assert.deepEqual(got.map((one) => one.body.status), ['working', 'done', 'working', 'done'])
  const ids = got.map((one) => one.body.session)
  assert.equal(ids[0], ids[1])
  assert.equal(ids[2], ids[3])
  assert.notEqual(ids[0], ids[2])
})

test('작업 도중 원격을 연결해도 한 세션은 처음 정한 프로젝트로 완료까지 보낸다', async () => {
  const { home, config, hook } = setup()
  const dev = path.join(temp(), 'dev')
  const corp = path.join(temp(), 'corp')
  fs.mkdirSync(corp)
  const got = await withServer(async (url) => {
    config(url, { accounts: ['github.com/me'], personal: [dev], company: [corp] })
    for (const [name, origin] of [['allowed', 'https://github.com/me/new.git'], ['refused', 'https://github.com/corp/secret.git']]) {
      const cwd = repo(path.join(dev, name))
      await hook({ hook_event_name: 'SubagentStart', agent_id: name, cwd })
      git(cwd, 'remote', 'add', 'origin', origin)
      await hook({ hook_event_name: 'SubagentStop', agent_id: name, cwd })
      // 완료한 뒤의 새 세션은 지금의 원격으로 다시 가린다
      await hook({ hook_event_name: 'SubagentStart', agent_id: `${name}-next`, cwd })
    }
    // 보내지 않기로 한 세션은 끝까지 보내지 않고, 회사 폴더로 옮겨 가면 회사가 먼저다
    const cwd = repo(path.join(dev, 'late'), 'https://github.com/corp/secret.git')
    await hook({ hook_event_name: 'SubagentStart', agent_id: 'late', cwd })
    git(cwd, 'remote', 'set-url', 'origin', 'https://github.com/me/new.git')
    await hook({ hook_event_name: 'SubagentStop', agent_id: 'late', cwd })
    await hook({ hook_event_name: 'SubagentStart', agent_id: 'moved', cwd: path.join(dev, 'allowed') })
    await hook({ hook_event_name: 'SubagentStop', agent_id: 'moved', cwd: corp })
  })
  const seen = got.map((one) => `${one.body.status} ${one.body.project.slice(0, 3)}`)
  assert.deepEqual(seen, ['working lo1', 'done lo1', 'working gh1', 'working lo1', 'done lo1', 'working gh1', 'done 비공개'])
  assert.equal(got[0].body.project, got[1].body.project)
  assert.equal(got[3].body.project, got[4].body.project)
  // 세션별 기록은 완료하면 지워지고, 남은 것에도 경로와 주소가 없다
  const left = fs.readdirSync(path.join(home, 'state'))
  assert.equal(left.length, 2)
  for (const name of left) assert.ok(!/github|corp|dev|\//.test(fs.readFileSync(path.join(home, 'state', name), 'utf8')))
})

test('회사 폴더는 Git을 읽지 않고 비공개 프로젝트 하나로 보내며, 허용한 개인 계정보다 먼저 본다', async () => {
  const { classify } = await import('./project.mjs')
  const root = temp()
  const company = path.join(root, 'work')
  const config = { projectKey: 'pk', company: [company], accounts: ['github.com/me'], personal: [root] }
  const hidden = { kind: 'company', project: '비공개 프로젝트' }
  // 개인 계정으로 포크한 저장소, 깨진 저장소, 일반 폴더 모두 같은 값이다
  assert.deepEqual(classify(path.join(repo(path.join(company, 'fork'), 'git@github.com:me/fork.git'), 'src'), config), hidden)
  fs.mkdirSync(path.join(company, 'broken'), { recursive: true })
  fs.writeFileSync(path.join(company, 'broken', '.git'), 'not a git file')
  assert.deepEqual(classify(path.join(company, 'broken'), config), hidden)
  assert.deepEqual(classify(path.join(company, 'plain', 'deep'), config), hidden)
  // 이름만 비슷한 폴더는 회사 폴더가 아니다
  assert.equal(classify(repo(path.join(root, 'work2'), 'git@github.com:me/mine.git'), config).kind, 'git')
  // 회사 저장소의 워크트리를 회사 폴더 밖에 만들어도 원래 저장소를 읽지 않고 회사로 본다
  const fork = path.join(company, 'fork')
  fs.writeFileSync(path.join(fork, 'a.txt'), 'a')
  git(fork, 'add', '.')
  git(fork, 'commit', '-q', '-m', 'first')
  git(fork, 'worktree', 'add', '-q', '-b', 'side', path.join(root, 'fork-side'))
  assert.deepEqual(classify(path.join(root, 'fork-side'), config), hidden)
  // 설정을 손으로 고쳐 목록 대신 글자 하나로 적어도 규칙이 꺼지지 않는다
  assert.deepEqual(classify(fork, { ...config, company }), hidden)
  // 파일 시스템 맨 위를 회사 폴더로 적으면 모든 폴더가 회사다
  assert.deepEqual(classify(path.join(root, 'work2'), { ...config, company: [path.parse(root).root] }), hidden)
  // 프로젝트용 키가 없어도 회사 폴더의 활동은 보낸다
  assert.deepEqual(classify(company, { company: [company] }), hidden)

  if (process.platform !== 'win32') {
    // 밖에서 회사 폴더를 가리키는 링크로 들어와도, 회사 폴더 안의 링크로 밖의 개인 저장소에 들어가도 회사로 본다
    fs.symlinkSync(path.join(company, 'fork'), path.join(root, 'shortcut'))
    assert.deepEqual(classify(path.join(root, 'shortcut', 'src'), config), hidden)
    fs.symlinkSync(path.join(root, 'work2'), path.join(company, 'mine'))
    assert.deepEqual(classify(path.join(company, 'mine'), config), hidden)
    // "링크/.."으로 적힌 경로도 실제로 가는 곳이 회사 폴더면 회사로 본다
    fs.mkdirSync(path.join(company, 'plain'), { recursive: true })
    assert.deepEqual(classify(`${path.join(root, 'shortcut')}/../plain`, config), hidden)
  }
})

test('같은 원격 저장소는 주소 형태, 폴더, 브랜치, 워크트리, 링크가 달라도 같은 ID이고 GitHub과 GitLab은 다르다', async () => {
  const { classify, normalizeRemote } = await import('./project.mjs')
  const root = temp()
  const config = { projectKey: 'pk', accounts: ['github.com/codinglarva', 'https://gitlab.com/CodingLarva/'] }
  const id = (dir, rules = config) => classify(dir, rules).project
  const forms = [
    'https://github.com/codinglarva/my-harness.git',
    'git@github.com:codinglarva/my-harness.git',
    'ssh://git@github.com/CodingLarva/My-Harness',
    'https://user:token@github.com/codinglarva/my-harness/',
    'ssh://git@ssh.github.com:443/codinglarva/my-harness.git',
    'git@github.com:/codinglarva/my-harness.git',
  ]
  const ids = forms.map((origin, i) => id(path.join(repo(path.join(root, `pc${i}`, 'any-name'), origin), 'src', 'deep')))
  assert.match(ids[0], /^gh1_[0-9a-f]{32}$/)
  assert.equal(new Set(ids).size, 1)

  // 주소 뒤의 주석과 옛 표기 [remote.origin]도 같은 저장소로 읽는다
  const written = ['[remote "origin"]\n\turl = git@github.com:codinglarva/my-harness.git # 주석\n', '[remote.origin]\n\turl = "https://github.com/codinglarva/my-harness.git" ; 주석\n'].map((text, i) => {
    const dir = repo(path.join(root, `written${i}`))
    fs.appendFileSync(path.join(dir, '.git', 'config'), text)
    return id(dir)
  })
  assert.deepEqual(written, [ids[0], ids[0]])
  // 머리말과 같은 줄에 적은 주소도 읽고, 보내는 주소만 바꾸는 규칙은 상관하지 않는다
  fs.appendFileSync(path.join(repo(path.join(root, 'joined')), '.git', 'config'), '[remote "origin"] url = https://github.com/codinglarva/my-harness\n\turl = "D:\\\\mirror\\\\my-harness.git"\n[url "git@github.com:"]\n\tpushInsteadOf = https://github.com/\n')
  assert.equal(id(path.join(root, 'joined')), ids[0])
  // 다른 파일을 끌어오는 설정은 적힌 origin이 있어도 믿지 않는다
  fs.appendFileSync(path.join(repo(path.join(root, 'included'), forms[0]), '.git', 'config'), '[include]\n\tpath = ../other\n')
  assert.equal(classify(path.join(root, 'included'), config).reason, 'git-error')

  // 브랜치를 바꾸거나 워크트리에서 작업해도 같다
  const main = path.join(root, 'pc0', 'any-name')
  fs.writeFileSync(path.join(main, 'a.txt'), 'a')
  git(main, 'add', '.')
  git(main, 'commit', '-q', '-m', 'first')
  git(main, 'checkout', '-q', '-b', 'feature')
  assert.equal(id(main), ids[0])
  const tree = path.join(root, 'trees', 'feature-2')
  git(main, 'worktree', 'add', '-q', '-b', 'feature-2', tree)
  assert.equal(fs.statSync(path.join(tree, '.git')).isFile(), true)
  assert.equal(id(tree), ids[0])
  if (process.platform !== 'win32') {
    fs.symlinkSync(main, path.join(root, 'link'))
    assert.equal(id(path.join(root, 'link', 'src')), ids[0])
  }

  // 같은 이름이라도 서비스, 소유자, 하위 그룹이 다르면 다른 프로젝트다
  const others = ['https://gitlab.com/codinglarva/my-harness.git', 'git@gitlab.com:codinglarva/team/my-harness.git', 'git@github.com:codinglarva/my-harness-2.git'].map((origin, i) =>
    id(repo(path.join(root, `other${i}`), origin)),
  )
  assert.match(others[0], /^gl1_[0-9a-f]{32}$/)
  assert.match(others[1], /^gl1_[0-9a-f]{32}$/)
  assert.equal(new Set([ids[0], ...others]).size, 4)
  assert.equal(others[0].slice(3), others[0].slice(3).toLowerCase())
  // 프로젝트용 키가 다르면 ID가 달라 주소를 짐작해도 맞춰 볼 수 없다
  assert.notEqual(id(main, { ...config, projectKey: 'other' }), ids[0])

  // 허용하지 않은 계정, 이름만 비슷한 계정, 자체 구축 Git, SSH 별칭, 로컬 원격은 보내지 않는다
  const skipped = (origin, i) => classify(repo(path.join(root, `skip${i}`), origin), { ...config, personal: [root] })
  const reasons = ['git@github.com:company/my-harness.git', 'git@github.com:codinglarva-corp/app.git', 'https://git.company.example/team/backend.git', 'git@github-work:codinglarva/my-harness.git', '/srv/git/app.git'].map(
    (origin, i) => skipped(origin, i),
  )
  assert.deepEqual(reasons.map((one) => [one.project, one.reason]), [[null, 'not-allowed'], [null, 'not-allowed'], [null, 'unsupported'], [null, 'unsupported'], [null, 'unsupported']])
  assert.equal(classify(main, { accounts: config.accounts }).reason, 'no-key')
  assert.equal(normalizeRemote('https://github.com/a b/c'), null)
  assert.equal(normalizeRemote('https://github.com/codinglarva/../other/repo.git'), null)
})

test('원격이 없는 개인 폴더는 프로젝트 루트로 구분하고, Git을 읽지 못하면 원격 없는 프로젝트로 넘기지 않는다', async () => {
  const { classify } = await import('./project.mjs')
  const root = temp()
  const dev = path.join(root, 'dev')
  const config = { projectKey: 'pk', personal: [dev] }
  const found = (dir) => classify(dir, config)
  fs.mkdirSync(path.join(dev, 'notes', 'sub'), { recursive: true })
  // 일반 폴더는 개인 폴더 바로 아래 폴더가 루트다
  const plain = found(path.join(dev, 'notes', 'sub'))
  assert.equal(plain.kind, 'local')
  assert.match(plain.project, /^lo1_[0-9a-f]{32}$/)
  assert.equal(found(path.join(dev, 'notes')).project, plain.project)
  // git init만 한 프로젝트는 저장소 폴더가 루트다. 워크트리도 같은 프로젝트다
  const app = repo(path.join(dev, 'group', 'app'))
  fs.mkdirSync(path.join(app, 'src'))
  const inited = found(path.join(app, 'src'))
  assert.equal(inited.kind, 'local')
  assert.notEqual(inited.project, plain.project)
  assert.notEqual(found(path.join(dev, 'group')).project, inited.project)
  fs.writeFileSync(path.join(app, 'a.txt'), 'a')
  git(app, 'add', '.')
  git(app, 'commit', '-q', '-m', 'first')
  git(app, 'worktree', 'add', '-q', '-b', 'side', path.join(dev, 'app-side'))
  assert.equal(found(path.join(dev, 'app-side')).project, inited.project)
  if (process.platform !== 'win32') {
    fs.symlinkSync(app, path.join(root, 'app-link'))
    assert.equal(found(path.join(root, 'app-link', 'src')).project, inited.project)
  }
  // 원격 없이 [remote]에 기본값만 적은 저장소도 로컬 프로젝트다
  fs.appendFileSync(path.join(repo(path.join(dev, 'defaults')), '.git', 'config'), '[remote]\n\tpushDefault = origin\n')
  assert.equal(found(path.join(dev, 'defaults')).kind, 'local')
  // 워크트리 전용 설정을 켰어도 거기에 원격이 없으면 그대로 로컬 프로젝트다
  git(repo(path.join(dev, 'sparse')), 'config', 'extensions.worktreeConfig', 'true')
  fs.writeFileSync(path.join(dev, 'sparse', '.git', 'config.worktree'), '[core]\n\tsparseCheckout = true\n')
  assert.equal(found(path.join(dev, 'sparse')).kind, 'local')
  // 개인 폴더가 저장소 안쪽에 하나 더 등록돼 있어도 저장소 하나는 프로젝트 하나다
  fs.mkdirSync(path.join(app, 'packages', 'a'), { recursive: true })
  assert.equal(classify(path.join(app, 'packages', 'a'), { ...config, personal: [dev, path.join(app, 'packages')] }).project, inited.project)
  // 개인 폴더가 겹쳐 있으면 적은 순서와 상관없이 가장 깊은 폴더 아래에서 프로젝트를 나눈다
  const inner = path.join(dev, 'hackathon')
  for (const name of ['a', 'b']) fs.mkdirSync(path.join(inner, name), { recursive: true })
  for (const personal of [[dev, inner], [inner, dev]]) {
    const [a, b] = ['a', 'b'].map((name) => classify(path.join(inner, name), { ...config, personal }).project)
    assert.notEqual(a, b)
    assert.equal(a, classify(path.join(inner, 'a'), { ...config, personal: [inner] }).project)
  }
  // origin 없이 다른 원격만 있는 저장소는 로컬로 넘기지 않는다
  git(repo(path.join(dev, 'upstream-only')), 'remote', 'add', 'upstream', 'https://git.company.example/team/app.git')
  assert.deepEqual(found(path.join(dev, 'upstream-only')), { kind: 'skip', project: null, reason: 'unsupported' })
  // 개인 폴더 밖이면 보내지 않는다
  fs.mkdirSync(path.join(root, 'elsewhere'))
  assert.deepEqual(found(path.join(root, 'elsewhere')), { kind: 'skip', project: null, reason: 'outside' })
  assert.equal(classify(undefined, config).reason, 'no-cwd')

  // 깨진 .git 파일, 끊어진 워크트리, 설정 파일이 없는 저장소는 개인 폴더 안이어도 로컬로 보내지 않는다
  fs.mkdirSync(path.join(dev, 'broken'))
  fs.writeFileSync(path.join(dev, 'broken', '.git'), 'garbage')
  fs.mkdirSync(path.join(dev, 'dangling'))
  fs.writeFileSync(path.join(dev, 'dangling', '.git'), `gitdir: ${path.join(root, 'gone', '.git', 'worktrees', 'x')}\n`)
  fs.mkdirSync(path.join(dev, 'empty', '.git'), { recursive: true })
  // 설정 파일이 깨졌거나 다른 파일을 끌어오면 원격이 있는지 알 수 없다
  fs.writeFileSync(path.join(repo(path.join(dev, 'garbled')), '.git', 'config'), 'not a config')
  fs.appendFileSync(path.join(repo(path.join(dev, 'included')), '.git', 'config'), '[include]\n\tpath = ../other\n')
  // Git이 받지 않는 줄이 있거나, 주소를 바꿔 쓰는 규칙이 있거나, 원격이 워크트리 전용 설정에 있으면 실제 원격을 알 수 없다
  const add = (name, text, file = 'config') => fs.appendFileSync(path.join(repo(path.join(dev, name)), '.git', file), text)
  const corp = 'https://github.com/corp/secret.git'
  add('unclosed', `[remote "origin"\n\turl = ${corp}\n`)
  add('stray', 'stray words\n')
  add('continued', `[remote "origin"]\n\turl = https://github.com/me/app\\\n-secret\n`)
  add('escaped', `[remote "ori\\gin"]\n\turl = ${corp}\n[remote "origin"]\n\turl = https://github.com/me/app\n`)
  add('emptied', `[remote "origin"]\n\turl = https://github.com/me/app\n\turl =\n\turl = ${corp}\n`)
  add('emptiedquoted', `[remote "origin"]\n\turl = https://github.com/me/app\n\turl = "" # c\n\turl = ${corp}\n`)
  fs.mkdirSync(path.join(repo(path.join(dev, 'oldstyle')), '.git', 'remotes'), { recursive: true })
  fs.writeFileSync(path.join(dev, 'oldstyle', '.git', 'remotes', 'origin'), `URL: ${corp}\n`)
  add('quoted', `[remote "origin"]\n\turl = "https://github.com/me/app"-secret\n`)
  add('rewritten', `[url "https://github.com/corp/"]\n\tinsteadOf = https://github.com/me/\n`)
  git(repo(path.join(dev, 'pertree')), 'config', 'extensions.worktreeConfig', 'true')
  add('pertree', `[remote "origin"]\n\turl = ${corp}\n`, 'config.worktree')
  for (const name of ['broken', 'dangling', 'empty', 'garbled', 'included', 'unclosed', 'stray', 'continued', 'escaped', 'emptied', 'emptiedquoted', 'oldstyle', 'quoted', 'rewritten', 'pertree']) assert.deepEqual(found(path.join(dev, name)), { kind: 'skip', project: null, reason: 'git-error' })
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

test('도구 사용은 기존 호출에서 3분마다 한 번만 활동을 갱신하고 종료 뒤에는 보내지 않는다', async () => {
  const { home, config, hook } = setup()
  const state = path.join(home, 'state')
  const use = () => hook({ hook_event_name: 'PostToolUse', agent_type: 'verifier' })
  const got = await withServer(async (url) => {
    config(url)
    await use()
    await hook({ hook_event_name: 'SubagentStart', agent_type: 'verifier' })
    const file = path.join(state, fs.readdirSync(state).find((s) => s.endsWith('.project')))
    // 시계를 기다리는 대신 마지막 전송 시각만 과거로 돌린다.
    const ago = (sec) => {
      const time = new Date(Date.now() - sec * 1000)
      fs.utimesSync(file, time, time)
      return fs.statSync(file).mtimeMs
    }
    const recent = ago(120)
    await use()
    assert.equal(fs.statSync(file).mtimeMs, recent)
    ago(181)
    await Promise.all([use(), use(), use()])
    await use()
    await hook({ hook_event_name: 'PermissionRequest', agent_type: 'verifier' })
    await use()
    await hook({ hook_event_name: 'SubagentStop', agent_type: 'verifier' })
    await use()
    assert.deepEqual(fs.readdirSync(state), [])
  })
  const rows = got.map(({ body }) => body)
  assert.deepEqual(rows.map((e) => e.status), ['review', 'review', 'waiting', 'review', 'done'])
  assert.deepEqual(rows[1], rows[0])
  assert.deepEqual(Object.keys(rows[1]).sort(), ['project', 'role', 'session', 'status'])
  assert.equal(rows[1].project, '비공개 프로젝트')
})

test('활동 갱신도 최초 전송 제외와 회사 폴더 우선 규칙을 지킨다', async () => {
  const { home, work, config, hook } = setup()
  const corp = temp()
  const state = path.join(home, 'state')
  const refresh = async (cwd) => {
    const file = path.join(state, fs.readdirSync(state).find((s) => s.endsWith('.project')))
    fs.utimesSync(file, 1, 1)
    await hook({ hook_event_name: 'PostToolUse', cwd })
  }
  const got = await withServer(async (url) => {
    config(url, {})
    await hook({ hook_event_name: 'SubagentStart' })
    config(url, { personal: [work], company: [corp] })
    await refresh(work)
    await refresh(corp)
    await hook({ hook_event_name: 'SubagentStop', cwd: corp })
    await hook({ hook_event_name: 'SubagentStart' })
    await refresh(corp)
    await hook({ hook_event_name: 'SubagentStop' })
  })
  assert.deepEqual(got.map(({ body }) => [body.status, body.project.slice(0, 3)]),
    [['working', 'lo1'], ['working', '비공개'], ['done', '비공개']])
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
  const { installScript, installConfig, installProjectKey, installCompany, installAccounts, installPersonal, register, nodeCommand } = await import('./install-codex.mjs')
  const { fingerprint } = await import('./project.mjs')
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
  // 점검 스크립트도 설정 폴더에 복사되어 다른 프로젝트 폴더에서 실행된다
  const elsewhere = path.join(root, 'elsewhere')
  fs.mkdirSync(elsewhere)
  const shown = spawnSync(process.execPath, [path.join(root, 'hq', 'doctor.mjs'), '--local'], { cwd: elsewhere, encoding: 'utf8', env: { ...process.env, PWD: elsewhere } }).stdout
  assert.match(shown, /이 폴더: 보내지 않음/)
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

  // 프로젝트용 키는 처음에 새로 만들고, 다시 실행하면 그대로 두며, 붙여 넣은 값으로만 바꾼다. 수집 키와 무관하다
  const [print, made] = await installProjectKey(async () => '')
  const projectKey = read(config).projectKey
  assert.match(projectKey, /^[0-9a-f]{64}$/)
  assert.deepEqual([made, print], ['새로 만듦', fingerprint(projectKey)])
  assert.ok(!print.includes(projectKey.slice(0, 8)))
  assert.deepEqual(await installProjectKey(async () => ''), [print, '기존 것 유지'])
  await installConfig(async () => 'rotated-again')
  assert.equal(read(config).projectKey, projectKey)
  assert.equal((await installProjectKey(async () => ' from-other-device '))[1], '입력한 값으로 바꿈')
  assert.equal(read(config).projectKey, 'from-other-device')

  // 없는 폴더와 틀린 계정 형식은 다시 묻고, 같은 것은 한 번만 적는다
  const work = path.join(root, 'work')
  fs.mkdirSync(work)
  const said = []
  const say = (line) => said.push(line)
  const feed = (...answers) => async () => answers.shift() ?? ''
  assert.equal(await installCompany(feed(path.join(root, 'missing'), work, work + path.sep, ''), say), 1)
  assert.equal(await installAccounts(feed('codinglarva', 'bitbucket.org/me', 'https://GitHub.com/CodingLarva/', 'github.com/codinglarva', 'gitlab.com/group/sub'), say), 2)
  assert.equal(await installPersonal(feed(root), say), 1)
  assert.equal(await installPersonal(feed()), 0)
  // 손으로 글자 하나만 적어 둔 규칙에 더해도 원래 것이 남는다
  fs.writeFileSync(config, JSON.stringify({ ...read(config), personal: root }))
  assert.equal(await installPersonal(feed(work)), 1)
  assert.deepEqual(read(config).personal, [root, work])
  fs.writeFileSync(config, JSON.stringify({ ...read(config), personal: [root] }))
  assert.deepEqual(read(config), { ...saved, key: 'rotated-again', projectKey: 'from-other-device', company: [work], accounts: ['github.com/codinglarva', 'gitlab.com/group/sub'], personal: [root] })
  assert.equal(said.filter((line) => !line.startsWith('더함')).length, 5)

  await assert.rejects(async () => {
    process.env.LARVA_HQ_HOME = path.join(root, 'empty')
    installScript()
    await installConfig(async () => ' ')
  })
})

test('진단 기록은 역할 이름, 상태, 분류 이름만 내 기기에 남긴다', async () => {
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
  assert.deepEqual(Object.keys(last().project).sort(), ['at', 'kind', 'reason'])
  assert.deepEqual([last().project.kind, last().project.reason], ['company', null])
  // 보내지 않은 호출은 사유만 남기고 서버에 닿지 않는다
  const quiet = await withServer(async (url) => {
    config(url, {})
    // 위에서 시작한 호출과 구분해야 전송 제외 분류가 섞이지 않는다.
    await hook({ hook_event_name: 'SubagentStart', agent_id: 'excluded' })
  })
  assert.deepEqual(quiet, [])
  assert.deepEqual([last().project.kind, last().project.reason], ['skip', 'outside'])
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
    for (const name of ['report.mjs', 'project.mjs', 'events.mjs']) fs.writeFileSync(path.join(home, name), '')
    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'wrong', projects: {} }))
    const found = await bad()
    assert.equal(found.length, 4)
    assert.ok(found[1].includes('프로젝트용 키'))
    assert.ok(found[0].includes('INGEST_KEY') && !found.join().includes('wrong'))

    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'right', projectKey: 'project-secret' }))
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

    // --local은 서버에 묻지 않고, 지금 폴더의 분류와 사유, 키의 지문만 보여 준다
    const asked = bodies.length
    const texts = async (dir, rules) => {
      fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ url, key: 'wrong', projectKey: 'project-secret', ...rules }))
      return (await diagnose({ home, codex, cwd: dir, local: true })).map((one) => one.text).join('\n')
    }
    const mine = repo(path.join(root, 'Secret-Folder'), 'https://tok123@github.com/Me/Secret-Repo.git')
    const shown = [
      [await texts(mine, { accounts: ['github.com/me'] }), /이 폴더: 허용한 계정의 원격 저장소 → gh1_[0-9a-f]{32}/],
      [await texts(mine, { accounts: ['github.com/other'] }), /이 폴더: 보내지 않음.*허용 목록/],
      [await texts(mine, { company: [root], accounts: ['github.com/me'] }), /이 폴더: 회사 폴더 → "비공개 프로젝트"/],
      [await texts(cwd, { personal: [root] }), /이 폴더: 개인 로컬 프로젝트 → lo1_[0-9a-f]{32}/],
      [await texts(cwd, {}), /이 폴더: 보내지 않음.*개인 작업 폴더/],
    ]
    for (const [text, pattern] of shown) {
      assert.match(text, pattern)
      assert.match(text, /프로젝트용 키 지문 [0-9a-f]{8} /)
      // 키, 원격 주소, 인증 정보는 어디에도 없고, 분류 줄에는 폴더 경로도 없다
      assert.ok(!/project-secret|wrong|tok123|secret-repo|INGEST_KEY/i.test(text))
      assert.ok(!text.split('\n').find((line) => line.startsWith('이 폴더')).includes(root))
    }
    assert.equal(bodies.length, asked)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

test('사장님은 허용된 곳에서 턴별 익명 ID와 동작만 전송하고, 대화 원문이나 프로젝트 값을 남기지 않는다', async () => {
  const { home, work, config, hook } = setup()
  const dev = repo(temp(), 'https://password@github.com/allowed/hidden.git')
  const personal = temp()
  const turn = { agent_type: null, agent_id: null, session_id: 'private-session', turn_id: 'private-turn', prompt: 'private-message' }
  const start = { ...turn, hook_event_name: 'UserPromptSubmit' }
  const stop = { ...turn, hook_event_name: 'Stop', last_assistant_message: 'private-reply' }
  const got = await withServer(async (url) => {
    config(url, { owner: true, company: [work], accounts: ['github.com/allowed'], personal: [personal] })
    await hook(start)
    await hook(stop)
    await hook({ ...start, turn_id: 'second', cwd: dev, prompt: '$harness-guide 고쳐줘' })
    await hook({ ...stop, turn_id: 'second', cwd: dev, hook_event_name: 'Interrupt' })
    await hook({ ...start, cwd: personal, turn_id: 'third', prompt: '같이 $codinglarva-studio:harness-guide' })
    await hook({ ...start, turn_id: 'fourth', prompt: '[$codinglarva-studio:harness-guide](skill://plugins_test/harness-guide) 설명' })
    await hook({ ...start, session_id: 'other', prompt: 'Guide, harness-guide, $harness-guidebook' })
  })
  assert.deepEqual(got.map((e) => e.body.status), ['working', 'done', 'guide', 'done', 'guide', 'guide', 'working'])
  for (const { key, body } of got) {
    assert.equal(key, 'k')
    assert.deepEqual(body, { session: body.session, status: body.status, role: 'owner', project: null })
    assert.match(body.session, /^[a-f0-9]{32}$/)
  }
  const ids = got.map((e) => e.body.session)
  assert.equal(ids[0], ids[1])
  assert.equal(ids[2], ids[3])
  assert.equal(new Set(ids).size, 5)
  assert.deepEqual(fs.readdirSync(home).sort(), ['config.json', 'last-owner.json'])
  const note = JSON.parse(fs.readFileSync(path.join(home, 'last-owner.json'), 'utf8'))
  assert.deepEqual(note, { at: note.at, event: 'UserPromptSubmit', status: 'working', result: 201 })
  assert.doesNotMatch(JSON.stringify([note, got]), /private|secret|harness|hidden|github|password|passwd|비공개/i)
})

test('선택하지 않은 기기, 제외 폴더, 서브에이전트와 잘못된 사장님 입력은 전송하지 않는다', async () => {
  const { home, work, config, hook } = setup()
  const start = { hook_event_name: 'UserPromptSubmit', agent_type: null, agent_id: null, turn_id: 't', prompt: '$harness-guide' }
  const got = await withServer(async (url) => {
    for (const owner of [undefined, false, 'true']) {
      config(url, { owner, company: [work] })
      await hook(start)
      await hook({ ...start, hook_event_name: 'Stop' })
    }
    config(url, { owner: true, company: [work], projectKey: '' })
    await hook(start)
    config(url, { owner: true, company: [work] })
    for (const invalid of [{ turn_id: '' }, { session_id: null }, { agent_id: 'a' }, { agent_type: 'default' }, { prompt: 4 }, { prompt: '' }]) {
      await hook({ ...start, ...invalid })
    }
    await hook({ ...start, hook_event_name: 'Stop', agent_id: 'a' })
    await hook({ ...start, hook_event_name: 'Interrupt', agent_type: 'analyst' })
    const cwd = repo(temp(), 'https://github.com/other/secret.git')
    await hook({ ...start, cwd })
    await hook({ ...start, cwd, hook_event_name: 'Stop' })
  })
  assert.deepEqual(got, [])
  const skipped = JSON.parse(fs.readFileSync(path.join(home, 'last-owner.json'), 'utf8'))
  assert.deepEqual(skipped, { at: skipped.at, event: 'Stop', reason: 'not-allowed' })
})

test('사장님 훅은 별도로 켜고 끄며 키, 직원 진단, 같은 그룹의 다른 훅을 보존한다', async () => {
  const { diagnose } = await import('./doctor.mjs')
  const { home, work, config, hook } = setup()
  const codex = temp()
  const env = { ...process.env, LARVA_HQ_HOME: home, CODEX_HOME: codex }
  const run = (...args) => execFileSync(process.execPath, [fileURLToPath(new URL('install-codex.mjs', import.meta.url)), ...args], { env, input: '\n'.repeat(6), encoding: 'utf8' })
  const hooksFile = path.join(codex, 'hooks.json')
  const configFile = path.join(home, 'config.json')
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
  const other = { type: 'command', command: `echo "${path.join(home, 'report.mjs')}"` }
  const show = async () => (await diagnose({ home, codex, cwd: work, local: true })).map((item) => item.text).join('\n')
  const got = await withServer(async (url) => {
    config(url)
    const original = read(configFile)
    for (let i = 0; i < 2; i++) {
      const output = run('--owner')
      assert.doesNotMatch(output, /INGEST_KEY|회사 작업 폴더|프로젝트용 키/)
      assert.deepEqual(read(configFile), { ...original, owner: true })
    }
    run()
    assert.equal(read(configFile).owner, true)
    const data = read(hooksFile)
    assert.equal(Object.keys(data.hooks).length, 7)
    for (const event of ['UserPromptSubmit', 'Stop', 'Interrupt']) {
      assert.equal(data.hooks[event].length, 1)
      assert.equal(data.hooks[event][0].hooks[0].async, true)
    }
    assert.equal(data.hooks.Interrupt[0].hooks[0].timeout, 3)
    data.hooks.Stop[0].hooks.push(other)
    fs.writeFileSync(hooksFile, JSON.stringify(data))
    await hook({ hook_event_name: 'SubagentStart' })
    const before = read(path.join(home, 'last.json'))
    const input = JSON.stringify({ session_id: 's', turn_id: 't', cwd: work, hook_event_name: 'UserPromptSubmit', prompt: 'secret' })
    await raw(input, home, path.join(home, 'report.mjs'))
    assert.deepEqual(read(path.join(home, 'last.json')), before)
    assert.match(await show(), /사장님 훅 3개 등록됨/)
    assert.match(await show(), /사장님 전송: UserPromptSubmit working → 201/)
    delete data.hooks.Interrupt
    fs.writeFileSync(hooksFile, JSON.stringify(data))
    assert.match(await show(), /사장님 훅 등록 누락: Interrupt/)
    run('--no-owner')
    run('--no-owner')
    assert.deepEqual(read(configFile), { ...original, owner: false })
    const after = read(hooksFile).hooks
    assert.deepEqual(after.Stop, [{ hooks: [other] }])
    assert.equal(after.UserPromptSubmit, undefined)
    assert.equal(after.Interrupt, undefined)
    assert.equal(Object.keys(after).length, 5)
    assert.match(await show(), /사장님 훅 꺼짐/)
    await raw(input, home)
  })
  assert.deepEqual(got.map((e) => e.body.role), ['implementer', 'owner'])
})
