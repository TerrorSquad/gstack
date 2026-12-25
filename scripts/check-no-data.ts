// The proof that the database can be taken out: strips a copy of the app (scripts/strip.ts), then type-checks,
// tests, builds and serves it, and asks every public page for an answer without a link to signing in.
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { stripData } from './strip'

const PAGES = ['/', '/pricing', '/terms', '/privacy', '/changelog', '/roadmap']
const PORT = 3020

const dir = mkdtempSync(join(tmpdir(), 'gstack-no-data-'))
const keep = process.argv.includes('--keep')
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { cwd: dir, stdio: 'inherit' })

try {
  // what git would ship, as it is on disk now
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
  for (const file of files.split('\n').filter((f) => f && existsSync(f))) {
    mkdirSync(join(dir, dirname(file)), { recursive: true })
    cpSync(file, join(dir, file), { verbatimSymlinks: true })
  }
  symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'))

  stripData(dir)
  const bin = (name: string) => join(dir, 'node_modules/.bin', name)
  run(bin('nuxt'), 'prepare')
  run(bin('nuxt'), 'typecheck')
  run(bin('vitest'), 'run')
  run(bin('nuxt'), 'build')

  const server = spawn('node', ['.output/server/index.mjs'], {
    cwd: dir,
    env: { ...process.env, PORT: String(PORT), NITRO_PORT: String(PORT) },
    stdio: 'inherit',
  })
  try {
    for (const path of PAGES) {
      let response: Response | undefined
      for (let i = 0; i < 40 && !response; i++) {
        response = await fetch(`http://localhost:${PORT}${path}`).catch(() => undefined)
        if (!response) await sleep(250)
      }
      if (response?.status !== 200) throw new Error(`${path} answered ${response?.status}`)
      const link = /href="\/(login|register|dashboard)/.exec(await response.text())
      if (link) throw new Error(`${path} still links to /${link[1]}`)
    }
  } finally {
    server.kill()
  }
  console.log(`without data: ok (${PAGES.length} pages)`)
} finally {
  if (keep) console.log(`kept in ${dir}`)
  else rmSync(dir, { recursive: true, force: true })
}
