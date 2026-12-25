import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'

import { tempDir } from '../lib/tmp.ts'
import { repo, write } from './repo.ts'

const bin = (name: string) => join(import.meta.dirname, `../bin/${name}.js`)

// put together, so this file does not hold what it tests for
const MAIL = ['jane.doe', 'corp.io'].join('@')
const HOME = ['', 'Users', 'jdoe', 'x'].join('/')

/** Run with a `gitleaks` of the test's own, which notes its arguments and exits as told. */
function run(name: string, dir: string, args: string[] = [], leaks = 0) {
  const tools = tempDir('kit-tools-')
  // like the real one: `version` answers, and leaks give the code asked for with --exit-code
  write(
    tools,
    'gitleaks',
    `#!/bin/sh\n[ "$1" = version ] && exit ${leaks === 127 ? 1 : 0}\necho "$*" >> ${tools}/calls\nexit ${leaks}\n`,
  )
  chmodSync(join(tools, 'gitleaks'), 0o755)
  const out = spawnSync('node', [bin(name), ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${tools}${delimiter}${process.env.PATH}` },
  })
  const calls = existsSync(join(tools, 'calls')) ? readFileSync(join(tools, 'calls'), 'utf8') : ''
  return { status: out.status, out: out.stdout + out.stderr, calls }
}

test('scrub: finds what any commit ever held, and keeps the values out of its output', () => {
  const r = repo({
    'kit.config.mjs': 'export default {}\n',
    '.gitignore': '.pii\n',
    'a.md': 'write to someone@example.com or git@github.com; see logo@2x.png and pnpm@12.1.0\n',
    'b.md':
      'postgres://u:p@db.example.com, Signed-off-by: bot <support@github.com>, /home/linuxbrew/bin\n',
    // package authors' notes are not this project's
    'pnpm-lock.yaml': `deprecated: ask ${MAIL}\n`,
  })
  const clean = run('kit-scrub', r.dir)
  assert.equal(clean.status, 0, clean.out)
  assert.match(clean.calls, /git .*--log-opts=--all/)

  r.write('old.txt', `ask ${MAIL}, it is in ${HOME}\n`)
  r.git('add', '-A')
  r.git('commit', '-qm', 'notes about Zebulon')
  rmSync(join(r.dir, 'old.txt'))
  r.git('add', '-A')
  r.git('commit', '-qm', 'gone')
  r.write('.pii', '# who\nzebulon\n')
  const out = run('kit-scrub', r.dir)
  assert.equal(out.status, 1, out.out)
  assert.match(out.out, /email 1.*old\.txt/s)
  assert.match(out.out, /home path 1/)
  assert.match(out.out, /word 1.*commit/s)
  assert.ok(!out.out.includes(MAIL) && !/zebulon/i.test(out.out), out.out)
  const report = readFileSync(join(r.dir, '.kit-scrub/report.tsv'), 'utf8')
  assert.match(report, new RegExp(`email\\t${MAIL}\\tnot in HEAD\\told\\.txt`))
  assert.equal(r.git('status', '--porcelain'), '')
})

test('scrub: a secret fails it, and --staged looks only at what is about to be committed', () => {
  const r = repo({ 'kit.config.mjs': 'export default {}\n' })
  assert.match(run('kit-scrub', r.dir, [], 3).out, /found secrets/)
  // one that is there but cannot run has found nothing, and the run is still not clean
  for (const code of [1, 127]) {
    const broken = run('kit-scrub', r.dir, [], code)
    assert.equal(broken.status, 1)
    assert.match(broken.out, /NOT looked for/)
  }
  r.write('new.txt', 'x')
  r.git('add', '-A')
  const staged = run('kit-scrub', r.dir, ['--staged'])
  assert.equal(staged.status, 0, staged.out)
  assert.match(staged.calls, /^dir /)
})

test('export: HEAD without what is private, checked before it is called clean', () => {
  const r = repo({
    'kit.config.mjs': "export default { export: { exclude: ['notes/**', 'kit.config.mjs'] } }\n",
    'README.md': 'public\n<!-- private -->\nsecret plan\n<!-- /private -->\nmore\n',
    'notes/plan.md': 'internal',
    '.env.prod': 'KEY=1',
    '.env.example': 'KEY=',
    '.gitignore': '.pii\n',
  })
  const out = join(tempDir('kit-out-'), 'public')
  const done = run('kit-export', r.dir, [out])
  assert.equal(done.status, 0, done.out)
  assert.equal(readFileSync(join(out, 'README.md'), 'utf8'), 'public\nmore\n')
  for (const gone of ['notes/plan.md', '.env.prod', 'kit.config.mjs', '.git'])
    assert.ok(!existsSync(join(out, gone)), gone)
  assert.ok(existsSync(join(out, '.env.example')))
  // into a folder that already has something: never
  assert.equal(run('kit-export', r.dir, [out]).status, 2)

  r.write('.pii', 'public\n')
  const bad = run('kit-export', r.dir, [join(tempDir('kit-out-'), 'p')])
  assert.equal(bad.status, 1)
  assert.match(bad.out, /README\.md: word/)

  r.write('.pii', 'nothing\n')
  r.write('README.md', 'a\n<!-- private -->\nnever closed\n')
  r.git('commit', '-qam', 'x')
  const open = run('kit-export', r.dir, [join(tempDir('kit-out-'), 'p')])
  assert.equal(open.status, 1)
  assert.match(open.out, /never closed/)
})
