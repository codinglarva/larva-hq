// Codex가 독립적으로 실행하는 두 훅 묶음. 사장님 훅은 기기별로 켠다.
export const STAFF_EVENTS = ['SubagentStart', 'SubagentStop', 'PermissionRequest', 'PostToolUse']
export const OWNER_EVENTS = ['UserPromptSubmit', 'Stop', 'Interrupt']

/** 다른 명령의 인자에 같은 경로가 들어 있어도 우리 훅으로 지우거나 집계하지 않는다. */
export function reportsTo(hook, script) {
  if (hook.type !== 'command' || typeof hook.command !== 'string') return false
  const suffix = ` "${script}"`
  if (!hook.command.endsWith(suffix)) return false
  const executable = hook.command.slice(0, -suffix.length)
  if (script.endsWith('.mjs') && executable === `"${process.execPath}"`) return true
  return script.endsWith('.py')
    ? /^(?:python3?|"(?:[^"]*[/\\])?python3?(?:\.exe)?")$/i.test(executable)
    : /^(?:node|"(?:[^"]*[/\\])?node(?:\.exe)?")$/i.test(executable)
}
