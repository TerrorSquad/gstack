// The proof that a variant of the app works: makes it in a copy (scripts/strip.ts) and treats the copy as a project of
// its own. It installs, holds no trace of Supabase in its code or settings, passes its checks, unit tests and build,
// and its browser tests against the built app. `none` also has to generate as plain static files; `d1` runs on the
// Workers runtime with a local database.
//
//   tsx scripts/check-set.ts none|d1 [--keep]
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { applySet, type SetName } from './strip'

const set = process.argv[2] as SetName
if (set !== 'none' && set !== 'd1')
  throw new Error('usage: tsx scripts/check-set.ts none|d1 [--keep]')

const PAGES = ['/', '/pricing', '/terms', '/privacy', '/changelog', '/roadmap']
// code and settings, not prose: none of it may still speak of Supabase
const SWEPT =
  /^(app|layers|server|shared|scripts|e2e|i18n|migrations|\.github)\/|^(package\.json|\.env\.example|forge\.toml|vercel\.json|wrangler\.jsonc|[^/]+\.config\.ts)$/

const dir = mkdtempSync(join(tmpdir(), `gstack-${set}-`))
const keep = process.argv.includes('--keep')
// a port of its own, so a dev server left running does not get tested in its place
const env = { ...process.env, CI: '1', E2E_PORT: set === 'd1' ? '3021' : '3020' }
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
  applySet(dir, set)
  // kit-check looks at what git tracks
  git(dir, 'init', '-q')
  git(dir, 'add', '-A')

  const leftovers = git(dir, 'ls-files').filter(
    (file) => SWEPT.test(file) && /supabase/i.test(readFileSync(join(dir, file), 'utf8')),
  )
  if (leftovers.length) throw new Error(`still speaks of Supabase:\n  ${leftovers.join('\n  ')}`)

  // its own node_modules: a package that was removed but is still imported must fail here
  run('pnpm', 'install', '--no-frozen-lockfile', '--prefer-offline')
  if (set === 'd1') {
    writeFileSync(
      join(dir, '.env'),
      [
        `NUXT_AUTH_SECRET=${'only-for-this-check-'.repeat(2)}`,
        // the specs sign in far more often than a person
        'NUXT_AUTH_RATE_LIMIT=off',
        'NUXT_PUBLIC_FEEDBACK_ENABLED=true',
        '',
      ].join('\n'),
    )
    run('pnpm', 'db:migrate')
  }
  for (const script of ['lint', 'lint:guards', 'typecheck', 'test', 'build']) run('pnpm', script)
  run('pnpm', 'test:e2e')

  if (set === 'none') {
    run('pnpm', 'generate')
    for (const path of PAGES) {
      const html = readFileSync(join(dir, '.output/public', path, 'index.html'), 'utf8')
      const link = /href="\/(login|register|dashboard)/.exec(html)
      if (link) throw new Error(`${path} still links to /${link[1]}`)
    }
  }
  console.log(`${set}: ok`)
} finally {
  if (keep) console.log(`kept in ${dir}`)
  else rmSync(dir, { recursive: true, force: true })
}
