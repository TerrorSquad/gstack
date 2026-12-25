import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { delimiter, join } from 'node:path'
import { after, test } from 'node:test'

import { tempDir } from '../lib/tmp.ts'
import { repo, write } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-ship.js')

// Stands in for GitHub's CLI: a pull request is merged into the bare repository that plays GitHub.
const GH = `#!/usr/bin/env node
const { execFileSync } = require('node:child_process')
const { appendFileSync, mkdtempSync, readFileSync } = require('node:fs')
const args = process.argv.slice(2)
const flag = (name) => args[args.indexOf(name) + 1]
appendFileSync(process.env.GH_LOG, args.slice(0, 2).join(' ') + ' ' + (flag('--base') ?? args[2] ?? '') + '\\n')
if (args[0] === 'pr' && args[1] === 'create') appendFileSync(process.env.GH_LOG + '.' + flag('--head').replaceAll('/', '-'), flag('--base'))
if (args[0] === 'pr' && args[1] === 'merge') {
  const head = args[2]
  const base = readFileSync(process.env.GH_LOG + '.' + head.replaceAll('/', '-'), 'utf8')
  const dir = mkdtempSync(process.env.GH_LOG + '-')
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=gh', '-c', 'user.email=gh@t', '-c', 'commit.gpgsign=false', ...a])
  execFileSync('git', ['clone', '-q', process.env.GH_ORIGIN, dir])
  git('checkout', '-q', base)
  git('merge', '-q', '--no-ff', '-m', 'Merge ' + head, 'origin/' + head)
  git('push', '-q', 'origin', base)
  require('node:fs').writeFileSync(process.env.GH_LOG + '.' + head.replaceAll('/', '-'), '')
}
if (args[1] === 'view') console.log('MERGED')
`

/** A project on a feature branch, with its "GitHub" and a live site that shows what was deployed. */
async function project(
  o: { version?: string; commit?: string; into?: string[]; more?: string } = {},
) {
  const away = tempDir('kit-ship-')
  const origin = join(away, 'origin.git')
  const into = o.into ?? ['main']
  const server = createServer((q, s) => {
    const file = join(away, 'live')
    s.end(existsSync(file) ? `{"version":"${readFileSync(file, 'utf8')}"}` : 'nothing')
  }).listen(0)
  await once(server, 'listening')
  after(() => server.close())
  const live = `http://127.0.0.1:${(server.address() as { port: number }).port}/health`
  const deploy = `node -e "require('node:fs').writeFileSync('${away}/live', require('./package.json').version)"`
  const r = repo({
    'package.json': `{\n  "name": "x",\n  "version": "${o.version ?? '1.2.0'}"\n}\n`,
    'kit.config.mjs': `export default { ship: { into: ${JSON.stringify(into)}, deploy: ${JSON.stringify(deploy)}, live: '${live}', wait: 3, check: 'test ! -e broken', ${o.more ?? ''} } }\n`,
  })
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  r.git('remote', 'add', 'origin', origin)
  r.git('config', 'user.name', 't')
  r.git('config', 'user.email', 't@t')
  r.git('config', 'core.hooksPath', '/dev/null')
  // the machine's own settings may sign everything
  r.git('config', 'commit.gpgsign', 'false')
  r.git('config', 'tag.gpgsign', 'false')
  r.git('tag', 'v1.2.0')
  r.git('push', '-q', 'origin', 'main', 'v1.2.0')
  for (const branch of into.filter((b) => b !== 'main'))
    r.git('push', '-q', 'origin', `main:${branch}`)
  r.git('switch', '-qc', 'feat/thing')
  r.write('thing', '1')
  r.git('add', '-A')
  r.git('commit', '-qm', o.commit ?? 'fix: a thing')
  write(away, 'bin/gh', GH)
  chmodSync(join(away, 'bin/gh'), 0o755)
  const env = {
    ...process.env,
    PATH: `${join(away, 'bin')}${delimiter}${process.env.PATH}`,
    GH_LOG: join(away, 'gh.log'),
    GH_ORIGIN: origin,
  }
  const ship = async (...args: string[]) => {
    const child = spawn('node', [BIN, ...args], { cwd: r.dir, env, timeout: 60_000 })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    const [status] = await once(child, 'close')
    return { status, out }
  }
  const remote = (...a: string[]) =>
    execFileSync('git', ['-C', origin, ...a], { encoding: 'utf8' }).trim()
  const gh = () => (existsSync(env.GH_LOG) ? readFileSync(env.GH_LOG, 'utf8') : '')
  const deployed = () =>
    existsSync(join(away, 'live')) ? readFileSync(join(away, 'live'), 'utf8') : undefined
  return { r, ship, remote, gh, deployed, live }
}

test('takes a branch to live: bumps from the commits, merges, tags, deploys, checks', async () => {
  const p = await project()
  const out = await p.ship('A thing')
  assert.equal(out.status, 0, out.out)
  assert.equal(p.deployed(), '1.2.1')
  assert.equal(p.remote('rev-parse', 'v1.2.1^{commit}'), p.remote('rev-parse', 'main'))
  assert.match(p.remote('show', 'main:package.json'), /"version": "1.2.1"/)
  assert.equal(p.remote('branch', '--list', 'feat/thing'), '')
  assert.match(out.out, /v1\.2\.1 is live/)
})

test('a feature makes it a minor version, a breaking change a major one', async () => {
  const feat = await project({ commit: 'feat(ui): new' })
  assert.equal((await feat.ship('x', '--dry-run')).out.match(/version ([\d.]+)/)?.[1], '1.3.0')
  const bang = await project({ commit: 'refactor!: gone' })
  assert.equal((await bang.ship('x', '--dry-run')).out.match(/version ([\d.]+)/)?.[1], '2.0.0')
})

test('ships the version written by hand when it has no tag yet, and changes nothing on a dry run', async () => {
  const p = await project({ version: '3.0.0' })
  const dry = await p.ship('x', '--dry-run')
  assert.equal(dry.status, 0, dry.out)
  assert.match(dry.out, /version 3\.0\.0/)
  assert.equal(p.gh(), '')
  assert.equal(p.deployed(), undefined)
  assert.equal(p.r.git('log', '--format=%s', '-1').trim(), 'fix: a thing')
})

test('goes through every branch in order', async () => {
  const p = await project({ into: ['development', 'main'] })
  const out = await p.ship('x')
  assert.equal(out.status, 0, out.out)
  assert.match(p.gh(), /pr create development\n[\s\S]*pr create main\n/)
  assert.equal(p.remote('rev-parse', 'v1.2.1^{commit}'), p.remote('rev-parse', 'main'))
})

test('stops before GitHub when a check fails, the tree is dirty, or the branch is behind', async () => {
  const failing = await project()
  failing.r.write('broken', '')
  failing.r.git('add', '-A')
  failing.r.git('commit', '-qm', 'fix: broken')
  assert.equal((await failing.ship('x')).status, 1)
  assert.equal(failing.gh(), '')

  const dirty = await project()
  dirty.r.write('thing', '2')
  assert.match((await dirty.ship('x')).out, /commit first/)

  const behind = await project()
  behind.r.git('switch', '-q', 'main')
  behind.r.write('other', '1')
  behind.r.git('add', '-A')
  behind.r.git('commit', '-qm', 'fix: other')
  behind.r.git('push', '-q', 'origin', 'main')
  behind.r.git('switch', '-q', 'feat/thing')
  assert.match((await behind.ship('x')).out, /behind origin\/main/)
  assert.equal(behind.gh(), '')

  const main = await project()
  main.r.git('switch', '-q', 'main')
  assert.match((await main.ship('x')).out, /make a branch/)
})

test('fails when the live site does not come up with the new version', async () => {
  const p = await project({ more: "deploy: 'true'," })
  const out = await p.ship('x')
  assert.equal(out.status, 1)
  assert.match(out.out, /does not show 1\.2\.1/)
})
