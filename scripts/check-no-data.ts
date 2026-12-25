// The proof that the database can be taken out: strips a copy of the app (scripts/strip.ts) and treats the copy as a
// project of its own. It installs, holds no trace of the database in its code or settings, passes its checks and tests,
// and generates as plain static files.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { stripData } from './strip'

const PAGES = ['/', '/pricing', '/terms', '/privacy', '/changelog', '/roadmap']
// code and settings, not prose: none of it may still speak of the database
const SWEPT =
  /^(app|layers|server|shared|scripts|e2e|i18n|\.github)\/|^(package\.json|\.env\.example|forge\.toml|vercel\.json|[^/]+\.config\.ts)$/

const dir = mkdtempSync(join(tmpdir(), 'gstack-no-data-'))
const keep = process.argv.includes('--keep')
// a port of its own, so a dev server left running does not get tested in its place
const env = { ...process.env, CI: '1', E2E_PORT: '3020' }
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { cwd: dir, stdio: 'inherit', env })
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).split('\n').filter(Boolean)

try {
  // what git would ship, as it is on disk now
  for (const file of git('.', 'ls-files', '-co', '--exclude-standard').filter((f) =>
    existsSync(f),
  )) {
    mkdirSync(join(dir, dirname(file)), { recursive: true })
    cpSync(file, join(dir, file), { verbatimSymlinks: true })
  }
  stripData(dir)
  // kit-check looks at what git tracks
  git(dir, 'init', '-q')
  git(dir, 'add', '-A')

  const leftovers = git(dir, 'ls-files').filter(
    (file) => SWEPT.test(file) && /supabase/i.test(readFileSync(join(dir, file), 'utf8')),
  )
  if (leftovers.length) throw new Error(`still speaks of Supabase:\n  ${leftovers.join('\n  ')}`)

  // its own node_modules: a package that was removed but is still imported must fail here
  run('pnpm', 'install', '--no-frozen-lockfile', '--prefer-offline')
  for (const script of ['lint', 'lint:guards', 'typecheck', 'test', 'build']) run('pnpm', script)
  run('pnpm', 'test:e2e')

  run('pnpm', 'generate')
  for (const path of PAGES) {
    const html = readFileSync(join(dir, '.output/public', path, 'index.html'), 'utf8')
    const link = /href="\/(login|register|dashboard)/.exec(html)
    if (link) throw new Error(`${path} still links to /${link[1]}`)
  }
  console.log(`without data: ok (${PAGES.length} static pages)`)
} finally {
  if (keep) console.log(`kept in ${dir}`)
  else rmSync(dir, { recursive: true, force: true })
}
