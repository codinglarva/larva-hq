// 작업 폴더가 어느 프로젝트인지 내 기기 안에서만 가린다. 경로와 원격 주소는 ID를 만드는 데만 쓰고 돌려주지 않는다.
//
// 순서: 회사 폴더 → Git 원격(허용한 계정만) → 원격이 없고 개인 작업 폴더 안이면 로컬 프로젝트 → 그 밖은 보내지 않는다.
// git 명령을 실행하지 않고 .git 안의 설정 파일만 읽는다.
import { createHmac, createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const HIDDEN = '비공개 프로젝트'

/** 보내지 않는 이유. 점검(doctor)이 이 낱말로 설명을 고른다. */
export const SKIPS = ['no-cwd', 'no-key', 'git-error', 'unsupported', 'not-allowed', 'outside']

const HOSTS = { 'github.com': 'gh', 'ssh.github.com': 'gh', 'gitlab.com': 'gl', 'altssh.gitlab.com': 'gl' }
const MAIN_HOST = { gh: 'github.com', gl: 'gitlab.com' }
const SEGMENT = /^(?!\.{1,2}$)[a-z0-9._-]+$/

// Windows의 긴 경로 머리말(\\\\?\\C:\\…)은 떼고 견준다
const expand = (folder) => path.resolve(String(folder).replace(/^\\\\[?.]\\(?=[a-z]:)/i, '').replace(/^~(?=$|[\\/])/, os.homedir()))
// Windows와 macOS의 파일 시스템은 보통 대소문자를 가리지 않는다
const fold = (full) => (process.platform === 'win32' || process.platform === 'darwin' ? full.toLowerCase() : full)
const list = (value) => (Array.isArray(value) ? value : [value]).filter((one) => typeof one === 'string' && one)
/** 링크를 푼 실제 경로. 아직 없는 하위 폴더는 있는 데까지 풀고 나머지를 붙인다. */
const real = (full) => {
  for (let dir = full, rest = []; ; rest.unshift(path.basename(dir)), dir = path.dirname(dir)) {
    try {
      return path.join(fs.realpathSync(dir), ...rest)
    } catch {
      if (path.dirname(dir) === dir) return full
    }
  }
}
const split = (full) => fold(full).split(path.sep).filter(Boolean)
const inside = (here, root) => root.every((part, i) => part === here[i])

/** 적힌 그대로의 경로와 심볼릭 링크를 따라간 경로 둘 다. 링크로 들어가든 링크로 나오든 폴더 규칙에 걸리게 한다. */
const both = (folder) => {
  const full = expand(folder)
  const ways = [full, real(full)]
  // "링크/.."처럼 적힌 경로는 운영체제가 실제로 가는 곳도 본다
  try {
    ways.push(fs.realpathSync.native(String(folder)))
  } catch {}
  return ways.map(split)
}
const within = (cwd, folders) => list(folders).some((folder) => both(folder).some((root) => both(cwd).some((here) => inside(here, root))))
/** 운영체제가 실제로 가는 경로. 없는 폴더면 적힌 경로에서 링크를 푼다. */
const physical = (cwd) => {
  try {
    return fs.realpathSync.native(cwd)
  } catch {
    return real(expand(cwd))
  }
}

/** 원격 주소를 "호스트/소유자/저장소" 소문자로 정리한다. 인증 정보, 포트, 끝의 .git은 버린다. 알 수 없는 형태면 null. */
export function normalizeRemote(url) {
  if (typeof url !== 'string') return null
  const text = url.trim()
  const web = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(text)
  const scp = web ? null : /^(?:[^@/\\]+@)?([^:/\\]+):(?!\\)(.+)$/.exec(text)
  const found = web ?? scp
  if (!found) return null
  const host = found[1].toLowerCase()
  const parts = found[2].toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '').split('/').filter(Boolean)
  if (parts.length < 2 || !parts.every((part) => SEGMENT.test(part))) return null
  return { host, parts }
}

/** 허용 목록의 한 줄("github.com/codinglarva")을 조각으로. 주소째 붙여 넣어도 받는다. 형식이 틀리면 null. */
export function accountParts(line) {
  if (typeof line !== 'string') return null
  const parts = line.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/\/+$/, '').split('/')
  if (parts.length < 2 || !MAIN_HOST[HOSTS[parts[0]]] || !parts.slice(1).every((part) => SEGMENT.test(part))) return null
  return [MAIN_HOST[HOSTS[parts[0]]], ...parts.slice(1)]
}

const HEAD = /^\s*\[\s*([a-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]/i
const NOTHING = /^\s*(?:[#;].*)?$/
// 주소는 통째로 따옴표에 넣었거나 따옴표와 역슬래시가 없는 것만 받는다
const PLAIN = /^(?:"([^"\\]*)"|([^#;"\\]*))\s*(?:[#;].*)?$/
const ENTRY = /^\s*([a-z][a-z0-9-]*)\s*(?:=\s*(.*))?$/i
const OFF = ['false', 'no', 'off', '0']

/**
 * .git 설정을 한 줄씩 읽는다. Git이 받지 않을 줄이 하나라도 있으면 null.
 * - origin: origin의 주소. 없으면 null
 * - remotes: 원격 구역의 수
 * - unsure: 다른 파일을 끌어오거나(include) 가져오는 주소를 바꿔 써서(url.*.insteadOf) 실제 원격을 알 수 없음
 * - perTree: 워크트리마다 따로 두는 설정(config.worktree)을 쓰는 저장소
 */
function scan(text) {
  const out = { origin: null, remotes: 0, unsure: false, perTree: false }
  let name = null
  let sub
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (NOTHING.test(line)) continue
    // 다음 줄로 이어지는 줄은 읽지 못한 것으로 친다
    if (/\\\s*$/.test(line)) return null
    let rest = line
    const head = HEAD.exec(line)
    if (head) {
      // 옛 표기 [remote.origin]도 받는다
      ;[name, sub] = [head[1].toLowerCase(), head[2]]
      const remote = (name === 'remote' && sub !== undefined) || name.startsWith('remote.')
      // 이름에 역슬래시가 든 원격은 Git이 풀어 읽은 이름을 알 수 없다
      if (remote && sub?.includes('\\')) return null
      if (remote) out.remotes += 1
      if (name === 'include' || name === 'includeif') out.unsure = true
      // 머리말과 같은 줄에 값을 적을 수도 있다
      rest = line.slice(head[0].length)
      if (NOTHING.test(rest)) continue
    }
    const entry = ENTRY.exec(rest)
    // 구역 밖의 값과 알 수 없는 줄도 읽지 못한 것으로 친다
    if (!entry || name === null) return null
    const key = entry[1].toLowerCase()
    // 보내는 주소만 바꾸는 pushInsteadOf는 가져오는 원격을 바꾸지 않는다
    if ((name === 'url' || name.startsWith('url.')) && key === 'insteadof') out.unsure = true
    const origin = (name === 'remote' && sub === 'origin') || (name === 'remote.origin' && sub === undefined)
    // 가져올 때는 첫 주소를 쓴다. 뒤에 더 적은 주소는 보내는 곳일 뿐이다
    if (origin && key === 'url') {
      const value = out.origin === null ? PLAIN.exec(entry[2] ?? '') : null
      // 빈 주소는 앞에 적은 주소를 지우므로 어느 주소가 쓰이는지 알 수 없다
      if (NOTHING.test((entry[2] ?? '').replace(/"/g, '')) || (out.origin === null && !value)) return null
      if (value) out.origin = (value[1] ?? value[2]).trim()
    }
    if (name === 'extensions' && key === 'worktreeconfig' && !OFF.includes((entry[2] ?? '').replace(/[#;].*$/, '').trim().toLowerCase())) out.perTree = true
  }
  return out
}

/**
 * 저장소 설정에서 origin의 주소를 찾는다. 원격이 하나도 없으면 null.
 * origin 없이 다른 원격만 있으면 'other', 실제 원격을 알 수 없으면 undefined.
 */
function originOf(common, gitdir) {
  const main = scan(fs.readFileSync(path.join(common, 'config'), 'utf8'))
  if (!main || main.unsure) return undefined
  if (main.perTree) {
    // 워크트리 전용 설정에 원격이 적혀 있으면 어느 쪽이 쓰이는지 가리지 않고 보내지 않는다
    let text = ''
    try {
      text = fs.readFileSync(path.join(gitdir, 'config.worktree'), 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') return undefined
    }
    const tree = scan(text)
    if (!tree || tree.unsure || tree.remotes) return undefined
  }
  // 설정 파일 밖에 원격을 적던 옛 방식(.git/remotes, .git/branches)이 남아 있으면 읽지 않고 보내지 않는다
  for (const old of ['remotes', 'branches']) {
    try {
      if (fs.readdirSync(path.join(common, old)).length) return undefined
    } catch (error) {
      if (error?.code !== 'ENOENT') return undefined
    }
  }
  return main.origin ?? (main.remotes ? 'other' : null)
}

/**
 * cwd에서 위로 올라가며 .git을 찾는다. 없으면 null.
 * 워크트리와 서브모듈은 .git이 파일이고, 워크트리의 설정은 원래 저장소(commondir)에 있다.
 * 읽다가 막히면 원격이 없는 것으로 넘기지 않고 error로 알린다.
 * .git이 회사 폴더 안의 저장소를 가리키면 읽지 않고 company로 알린다.
 */
function findRepo(cwd, company) {
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    const dot = path.join(dir, '.git')
    let stat = null
    try {
      stat = fs.statSync(dot)
    } catch (error) {
      if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') return { error: true }
    }
    if (stat) {
      try {
        let gitdir = dot
        if (!stat.isDirectory()) {
          const link = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dot, 'utf8'))
          if (!link) return { error: true }
          gitdir = path.resolve(dir, link[1])
        }
        if (within(gitdir, company)) return { company: true }
        let common = gitdir
        const pointer = path.join(gitdir, 'commondir')
        if (fs.existsSync(pointer)) common = path.resolve(gitdir, fs.readFileSync(pointer, 'utf8').trim())
        if (within(common, company)) return { company: true }
        const origin = originOf(common, gitdir)
        if (origin === undefined) return { error: true }
        // 워크트리는 원래 저장소 폴더를 루트로 삼아 같은 프로젝트로 묶는다
        const root = common !== gitdir && path.basename(common) === '.git' ? path.dirname(common) : dir
        return { root: real(root), origin }
      } catch {
        return { error: true }
      }
    }
    if (path.dirname(dir) === dir) return null
  }
}

const idOf = (prefix, key, text) => `${prefix}1_${createHmac('sha256', key).update(text).digest('hex').slice(0, 32)}`

/** 기기끼리 프로젝트용 키가 같은지 견줄 짧은 값. 키를 되찾을 수 없다. */
export const fingerprint = (key) => createHash('sha256').update(`larva-hq:${key}`).digest('hex').slice(0, 8)

/**
 * 작업 폴더를 분류한다.
 * - { kind: 'company', project: '비공개 프로젝트' }  회사 폴더. Git을 읽지 않는다.
 * - { kind: 'git', project: 'gh1_…' | 'gl1_…' }     허용한 계정의 원격 저장소
 * - { kind: 'local', project: 'lo1_…' }              원격이 없는 개인 작업 폴더 안의 프로젝트
 * - { kind: 'skip', project: null, reason }          보내지 않는다
 */
export function classify(cwd, config) {
  const skip = (reason) => ({ kind: 'skip', project: null, reason })
  if (typeof cwd !== 'string' || !cwd) return skip('no-cwd')
  const hidden = { kind: 'company', project: HIDDEN }
  if (within(cwd, config?.company)) return hidden

  const key = typeof config?.projectKey === 'string' ? config.projectKey : ''
  const here = physical(cwd)
  const repo = findRepo(here, config?.company)
  if (repo?.company) return hidden
  if (repo?.error) return skip('git-error')
  // origin 없이 다른 원격만 있으면 어느 저장소인지 정할 수 없어 보내지 않는다
  if (repo?.origin === 'other') return skip('unsupported')

  if (repo?.origin != null) {
    const remote = normalizeRemote(repo.origin)
    const prefix = remote && HOSTS[remote.host]
    if (!prefix) return skip('unsupported')
    const full = [MAIN_HOST[prefix], ...remote.parts]
    const allowed = list(config?.accounts).map(accountParts).some((one) => one && inside(full, one))
    if (!allowed) return skip('not-allowed')
    if (!key) return skip('no-key')
    return { kind: 'git', project: idOf(prefix, key, full.join('/')) }
  }

  // 개인 폴더가 겹쳐 있으면 가장 깊은 것을 기준으로 삼는다
  const homes = list(config?.personal)
    .map((folder) => real(expand(folder)))
    .filter((root) => inside(split(here), split(root)))
    .sort((a, b) => split(b).length - split(a).length)
  const home = homes[0]
  if (!home) return skip('outside')
  if (!key) return skip('no-key')
  // 저장소 폴더가 있으면 그곳을, 없으면 개인 작업 폴더 바로 아래 폴더를 프로젝트 루트로 본다
  const child = path.join(fold(home), path.relative(fold(home), fold(here)).split(path.sep)[0] ?? '')
  const root = repo && homes.some((one) => inside(split(repo.root), split(one))) ? repo.root : child
  return { kind: 'local', project: idOf('lo', key, `local:${fold(root)}`) }
}
