// A Claude Code PreToolUse hook for Bash: two mistakes that cost an hour each, refused before they happen.
//   - npm or npx in a pnpm project: a second lockfile, a different node_modules
//   - wiping or reseeding the database while this project's Playwright runs: the run's users vanish and every spec fails
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function read() {
  try {
    return JSON.parse(readFileSync(0, 'utf8')) as {
      cwd?: string
      tool_input?: { command?: string }
    }
  } catch {
    return {}
  }
}
const { cwd = process.cwd(), tool_input } = read()
const command = tool_input?.command ?? ''

function refuse(why: string): never {
  console.error(why)
  process.exit(2)
}
// where a command can start: the line's beginning, or after ; & | ( and any VAR=value
const starts = (words: string) => new RegExp(`(^|[;&|(\\n])\\s*(\\w+=\\S*\\s+)*(${words})`)

const root = process.env.CLAUDE_PROJECT_DIR ?? cwd
if (existsSync(join(root, 'pnpm-lock.yaml')) && starts('(npm|npx)(\\s|$)').test(command))
  refuse('This project uses pnpm: pnpm add, pnpm exec, pnpm dlx. Never npm or npx.')

const wipes = starts(
  '(pnpm\\s+(exec\\s+)?)?(supabase\\s+(db\\s+reset|test\\s+db)|(db:reset|test:db|seed)(\\s|$))',
)
// Another project has its own database: a run is not ours when its command names a node_modules outside `root`.
function playwrightRunsHere() {
  const pids = spawnSync('pgrep', ['-f', 'playwright(/test)?/cli[.]js test'], { encoding: 'utf8' })
  return pids.stdout.split('\n').some((pid) => {
    if (!pid) return false
    const line = spawnSync('ps', ['-o', 'command=', '-p', pid], { encoding: 'utf8' }).stdout
    const from = /\s(\/\S*?)\/node_modules\//.exec(line)?.[1]
    return !from || `${from}/`.startsWith(`${root}/`)
  })
}

if (wipes.test(command) && playwrightRunsHere())
  refuse(
    'A Playwright run is in progress: resetting or reseeding now wipes the users it logs in with. Wait for it.',
  )
