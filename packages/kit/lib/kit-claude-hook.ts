// A Claude Code PreToolUse hook for Bash: two mistakes that cost an hour each, refused before they happen.
//   - npm or npx in a pnpm project: a second lockfile, a different node_modules
//   - wiping or reseeding the database while Playwright runs: the run's users vanish and every spec fails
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
if (
  wipes.test(command) &&
  spawnSync('pgrep', ['-f', 'playwright(/test)?/cli[.]js test']).status === 0
)
  refuse(
    'A Playwright run is in progress: resetting or reseeding now wipes the users it logs in with. Wait for it.',
  )
