// The proof that each choice `pnpm run setup` offers works: makes it in a copy (scripts/strip.ts) and treats the copy
// as a project of its own. It installs, holds no leftover of what was dropped, passes its checks, unit tests and build,
// and its browser tests against the built app. A plain site also has to generate as static files. With Supabase, the
// local stack must be running; D1 runs on the Workers runtime with a local database.
//
//   tsx scripts/check-set.ts supabase|d1|none [--host vercel|cloudflare] [--bare] [--full] [--keep]
//   tsx scripts/check-set.ts all        # every choice, each with --full
//
// `--bare` drops every optional feature; without it they are all kept.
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
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { envFor } from './setup'
import { applyChoice, type Data, featuresFor, type Host, HOSTS, leaveTemplate } from './strip'

/** Every kind of data with all features and with none, and each host once. */
const ALL = [
  ['supabase'],
  ['supabase', '--bare'],
  ['d1'],
  ['d1', '--bare'],
  ['none'],
  ['none', '--host', 'vercel', '--bare'],
]

// code, settings and the guides an agent reads: none of them may speak of what is not there
const SWEPT =
  /^(app|layers|server|shared|scripts|e2e|i18n|migrations|\.github|\.claude)\/|^(package\.json|\.env\.example|forge\.toml|vercel\.json|wrangler\.jsonc|README\.md|CLAUDE\.md|[^/]+\.config\.ts)$/

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).split('\n').filter(Boolean)

async function check(
  data: Data,
  host: Host,
  { bare = false, keep = false, full = false, open = false },
) {
  const label = `${data} on ${host}, ${bare ? 'no optional features' : 'every feature'}`
  const dir = mkdtempSync(join(tmpdir(), `gstack-${data}-`))
  // a port of its own, so a dev server left running does not get tested in its place
  const env = {
    ...process.env,
    CI: '1',
    E2E_PORT: { supabase: '3022', d1: '3021', none: '3020' }[data],
  }
  const run = (command: string, ...args: string[]) =>
    execFileSync(command, args, { cwd: dir, stdio: 'inherit', env })

  console.log(`\n=== ${label}`)
  try {
    // what git would ship, as it is on disk now
    for (const file of git('.', 'ls-files', '-co', '--exclude-standard').filter((f) =>
      existsSync(f),
    )) {
      mkdirSync(join(dir, dirname(file)), { recursive: true })
      cpSync(file, join(dir, file), { verbatimSymlinks: true })
    }
    const features = bare ? [] : featuresFor(data)
    const choice = { data, host, features }
    applyChoice(dir, choice)
    // the shared scripts as they are here, where a real project takes a release
    leaveTemplate(dir, {
      name: 'Check',
      choice,
      kit: `file:${resolve('packages/kit')}`,
      today: new Date().toISOString().slice(0, 10),
      about: { open, description: 'Checked here.', repo: 'owner/check' },
    })
    // kit-check looks at what git tracks
    git(dir, 'init', '-q')
    git(dir, 'add', '-A')

    const tracked = git(dir, 'ls-files')
    const holding = (pattern: RegExp) =>
      tracked.filter(
        (file) => SWEPT.test(file) && pattern.test(readFileSync(join(dir, file), 'utf8')),
      )
    if (data !== 'supabase' && holding(/supabase/i).length)
      throw new Error(`still speaks of Supabase:\n  ${holding(/supabase/i).join('\n  ')}`)
    // tenants and row security come with Supabase only, so no page may promise them without it
    const promised = holding(/multi-?tenan|Row Level Security/i).filter((f) =>
      f.startsWith('i18n/'),
    )
    if (data !== 'supabase' && promised.length)
      throw new Error(`still promises tenants:\n  ${promised.join('\n  ')}`)
    const marked = holding(/^[ \t]*(\/\/|#|<!--) \/?strip:/m)
    if (marked.length) throw new Error(`marks left behind:\n  ${marked.join('\n  ')}`)

    // a layer that is listed and gone only warns, so it is asked here
    const listed = [
      ...readFileSync(join(dir, 'nuxt.config.ts'), 'utf8').matchAll(/'\.\/(layers\/[^']+)'/g),
    ]
    const missing = listed.map((m) => m[1]!).filter((layer) => !existsSync(join(dir, layer)))
    if (missing.length) throw new Error(`nuxt.config.ts still extends ${missing.join(', ')}`)

    // its own node_modules: a package that was removed but is still imported must fail here
    run('pnpm', 'install', '--no-frozen-lockfile', '--prefer-offline')
    // as `setup` does
    run('pnpm', 'fmt')
    // the .env `setup` writes, empty lines and switched-on features included
    const { integrations } = (await import(
      pathToFileURL(join(dir, 'scripts/integrations.ts')).href
    )) as { integrations: Parameters<typeof envFor>[2] }
    let envFile = envFor(readFileSync(join(dir, '.env.example'), 'utf8'), features, integrations)
    if (data === 'supabase') {
      if (!existsSync('.env')) throw new Error('needs .env with the local Supabase keys')
      // the later line wins
      envFile += `\n${readFileSync('.env', 'utf8')}`
    }
    writeFileSync(join(dir, '.env'), envFile)
    if (data === 'd1') run('pnpm', 'db:migrate')
    if (full) {
      // exactly what the project's owner will run, dev server and all; it sets CI itself where it wants it
      run('pnpm', 'lint:guards')
      execFileSync('pnpm', ['verify'], { cwd: dir, stdio: 'inherit', env: { ...env, CI: '' } })
    } else {
      for (const script of [
        'fmt:check',
        'lint',
        'lint:guards',
        'typecheck',
        'test:coverage',
        'build',
      ])
        run('pnpm', script)
      run('pnpm', 'test:e2e')
    }

    if (data === 'none') {
      run('pnpm', 'generate')
      // a generated page must name the site, not the machine that generated it
      const home = readFileSync(join(dir, '.output/public/index.html'), 'utf8')
      const canonical = /<link[^>]*rel="canonical"[^>]*>/.exec(home)?.[0] ?? 'no canonical link'
      if (!canonical.includes('https://example.com')) throw new Error(`canonical: ${canonical}`)
      const sitemap = readFileSync(join(dir, '.output/public/sitemap.xml'), 'utf8')
      for (const [, path] of sitemap.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)) {
        const html = readFileSync(join(dir, '.output/public', path || '/', 'index.html'), 'utf8')
        const link = /href="\/(login|register|dashboard)/.exec(html)
        if (link) throw new Error(`${path} still links to /${link[1]}`)
      }
      if (host === 'cloudflare') run('pnpm', 'exec', 'cf', 'deploy', '.output/public', '--dry-run')
    }
    console.log(`ok: ${label}`)
  } catch (error) {
    // a failure that does not repeat is only explained by what it left behind
    keep = true
    throw error
  } finally {
    if (keep) console.log(`kept in ${dir}`)
    else rmSync(dir, { recursive: true, force: true })
  }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: 'string' },
    bare: { type: 'boolean' },
    keep: { type: 'boolean' },
    full: { type: 'boolean' },
    public: { type: 'boolean' },
  },
})
const [what] = positionals
if (what === 'all')
  for (const args of ALL)
    execFileSync('pnpm', ['exec', 'tsx', 'scripts/check-set.ts', ...args, '--full'], {
      stdio: 'inherit',
    })
else if (what && what in HOSTS)
  await check(what as Data, (values.host ?? HOSTS[what as Data][0]) as Host, {
    ...values,
    open: values.public,
  })
else
  throw new Error(
    'usage: tsx scripts/check-set.ts supabase|d1|none|all [--host h] [--bare] [--full] [--keep]',
  )
