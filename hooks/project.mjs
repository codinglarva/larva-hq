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
const SEGMENT = /^[a-z0-9._-]+$/

const expand = (folder) => path.resolve(String(folder).replace(/^~(?=$|[\\/])/, os.homedir()))
const fold = (full) => (process.platform === 'win32' ? full.toLowerCase() : full)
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
const inside = (here, root) => root.length > 0 && root.every((part, i) => part === here[i])

/** 적힌 그대로의 경로와 심볼릭 링크를 따라간 경로 둘 다. 링크로 들어가든 링크로 나오든 폴더 규칙에 걸리게 한다. */
const both = (folder) => {
  const full = expand(folder)
  return [split(full), split(real(full))]
}
const within = (cwd, folders) =>
  (Array.isArray(folders) ? folders : []).some((folder) => typeof folder === 'string' && folder && both(folder).some((root) => both(cwd).some((here) => inside(here, root))))

/** 원격 주소를 "호스트/소유자/저장소" 소문자로 정리한다. 인증 정보, 포트, 끝의 .git은 버린다. 알 수 없는 형태면 null. */
export function normalizeRemote(url) {
  if (typeof url !== 'string') return null
  const text = url.trim()
  const web = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(text)
  const scp = web ? null : /^(?:[^@/\\]+@)?([^:/\\]+):(?![/\\])(.+)$/.exec(text)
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

/** .git 설정에서 origin의 주소를 찾는다. origin이 없으면 null. */
function originOf(text) {
  let section = false
  for (const line of text.split(/\r?\n/)) {
    const head = /^\s*\[\s*([^\s\]"]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]/.exec(line)
    if (head) {
      section = head[1].toLowerCase() === 'remote' && head[2] === 'origin'
      continue
    }
    const url = section && /^\s*url\s*=\s*(.*?)\s*$/i.exec(line)
    if (url) return url[1].replace(/^"(.*)"$/, '$1')
  }
  return null
}

/**
 * cwd에서 위로 올라가며 .git을 찾는다. 없으면 null.
 * 워크트리와 서브모듈은 .git이 파일이고, 워크트리의 설정은 원래 저장소(commondir)에 있다.
 * 읽다가 막히면 원격이 없는 것으로 넘기지 않고 error로 알린다.
 */
function findRepo(cwd) {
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
        let common = gitdir
        const pointer = path.join(gitdir, 'commondir')
        if (fs.existsSync(pointer)) common = path.resolve(gitdir, fs.readFileSync(pointer, 'utf8').trim())
        const origin = originOf(fs.readFileSync(path.join(common, 'config'), 'utf8'))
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
  if (within(cwd, config?.company)) return { kind: 'company', project: HIDDEN }

  const key = typeof config?.projectKey === 'string' ? config.projectKey : ''
  const here = real(expand(cwd))
  const repo = findRepo(here)
  if (repo?.error) return skip('git-error')

  if (repo?.origin != null) {
    const remote = normalizeRemote(repo.origin)
    const prefix = remote && HOSTS[remote.host]
    if (!prefix) return skip('unsupported')
    const full = [MAIN_HOST[prefix], ...remote.parts]
    const allowed = (Array.isArray(config?.accounts) ? config.accounts : []).map(accountParts).some((one) => one && inside(full, one))
    if (!allowed) return skip('not-allowed')
    if (!key) return skip('no-key')
    return { kind: 'git', project: idOf(prefix, key, full.join('/')) }
  }

  const personal = (Array.isArray(config?.personal) ? config.personal : []).filter((folder) => typeof folder === 'string' && folder)
  const home = personal.map((folder) => real(expand(folder))).find((root) => inside(split(here), split(root)))
  if (!home) return skip('outside')
  if (!key) return skip('no-key')
  // 저장소 폴더가 있으면 그곳을, 없으면 개인 작업 폴더 바로 아래 폴더를 프로젝트 루트로 본다
  const child = path.join(home, path.relative(home, here).split(path.sep)[0] ?? '')
  const root = repo && inside(split(repo.root), split(home)) ? repo.root : child
  return { kind: 'local', project: idOf('lo', key, `local:${fold(root)}`) }
}
