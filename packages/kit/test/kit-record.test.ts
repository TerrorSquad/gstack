// The recording is faked: the "browser suite" writes the records a real one would.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-test.js')

const FAKE = `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const files = process.argv.slice(2)
appendFileSync('.git/ran.log', 'e2e ' + files.join(' ') + '\\n')
const dir = process.env.KIT_RECORD_DIR
if (dir) {
  JSON.parse(readFileSync('records.json', 'utf8')).forEach((r, i) => {
    const used = r.used.map((u) => '../../../' + u)
    writeFileSync(join(dir, i + '.json'), JSON.stringify({ file: resolve(r.spec), ok: r.ok ?? true, blind: r.blind ?? false, used }))
  })
}
if (existsSync('.git/fail-e2e')) process.exit(1)
`

const RECORDS = [
  {
    spec: 'e2e/badge.spec.ts',
    used: ['app/components/Badge.vue', 'app/components/Header.vue'],
  },
  {
    spec: 'e2e/billing.spec.ts',
    used: ['app/components/settings/Billing.vue', 'app/components/Header.vue'],
  },
  { spec: 'e2e/failed.spec.ts', ok: false, used: ['app/components/Header.vue'] },
  { spec: 'e2e/two-people.spec.ts', used: ['app/components/Header.vue'] },
]

const config = (more = '', record = 'true') => `export default {
  everything: ['package.json'],
  ignore: ['**/*.md'],
  suites: [{ name: 'e2e', run: ['node', 'fake.mjs'], tests: ['e2e/**/*.spec.ts'], record: ${record} ${more} }],
}
`

function project(extra: Record<string, string> = {}) {
  const r = repo({
    'kit.config.mjs': config(),
    'package.json': '{}',
    'fake.mjs': FAKE,
    'records.json': JSON.stringify(RECORDS),
    'app/components/Badge.vue': '<template><p /></template>\n',
    'app/components/settings/Billing.vue': '<template><p /></template>\n',
    'app/components/Header.vue': '<template><p /></template>\n',
    'app/utils/sum.ts': 'export const sum = 1\n',
    'e2e/badge.spec.ts': '\n',
    'e2e/billing.spec.ts': '\n',
    'e2e/failed.spec.ts': '\n',
    'e2e/two-people.spec.ts': 'await browser.newContext()\n',
    ...extra,
  })
  r.git('switch', '-qc', 'work')
  return r
}

function run(r: ReturnType<typeof project>, ...args: string[]) {
  const log = join(r.dir, '.git/ran.log')
  rmSync(log, { force: true })
  const out = spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8' })
  const ran = existsSync(log)
    ? readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((l) => l.trim())
    : []
  return { code: out.status, ran, out: out.stdout + out.stderr }
}

const change = (r: ReturnType<typeof project>, path: string) =>
  r.write(path, `<template><p>new</p></template>\n`)
const ALWAYS = 'e2e/failed.spec.ts'
const OWN = 'e2e/two-people.spec.ts'

/** A project with a recording made, back to no changes. */
function recorded(extra: Record<string, string> = {}) {
  const r = project(extra)
  const full = run(r, '--all')
  assert.equal(full.code, 0, full.out)
  return r
}

test('a full run records; then a component runs the specs that ran it, plus those that cannot be trusted', () => {
  const r = recorded()
  change(r, 'app/components/Badge.vue')
  assert.deepEqual(run(r).ran, [`e2e e2e/badge.spec.ts ${ALWAYS} ${OWN}`])
})

test('without a recording, and for anything but a component, everything runs', () => {
  const r = project()
  change(r, 'app/components/Badge.vue')
  assert.deepEqual(run(r, '--list').ran, [])
  assert.match(run(r, '--list').out, /all: app\/components\/Badge\.vue/)
  const done = recorded()
  done.write('app/utils/sum.ts', 'export const sum = 2\n')
  assert.deepEqual(run(done).ran, ['e2e'])
})

test('a new spec is not in the recording, so it runs', () => {
  const r = recorded()
  r.write('e2e/new.spec.ts', '\n')
  change(r, 'app/components/settings/Billing.vue')
  assert.deepEqual(run(r).ran, [`e2e e2e/billing.spec.ts ${ALWAYS} e2e/new.spec.ts ${OWN}`])
})

test('a component that another one started using since the recording brings the specs of that one', () => {
  const r = recorded()
  r.write('app/components/Badge.vue', '<template><SettingsBilling /></template>\n')
  r.git('commit', '-qam', 'use it')
  change(r, 'app/components/settings/Billing.vue')
  assert.match(run(r, '--list').out, /badge\.spec\.ts/)
})

test('a failing run still records what passed', () => {
  const r = project()
  r.write('.git/fail-e2e', '')
  assert.equal(run(r, '--all').code, 1)
  change(r, 'app/components/Badge.vue')
  assert.match(run(r, '--list').out, /3 of 4/)
})

test('an old recording is not trusted', () => {
  const r = recorded({ 'kit.config.mjs': config('', '{ maxAge: 1 }') })
  for (const n of [1, 2]) {
    r.write('notes.md', `${n}\n`)
    r.git('add', '-A')
    r.git('commit', '-qm', `n${n}`)
  }
  change(r, 'app/components/Badge.vue')
  const out = run(r, '--list').out
  assert.match(out, /recording is 2 commits old/)
  assert.match(out, /all/)
})

test('a run that could not see the sources records nothing', () => {
  const r = project({
    'records.json': JSON.stringify(
      structuredClone(RECORDS).map((x) => Object.assign(x, { blind: true })),
    ),
  })
  run(r, '--all')
  change(r, 'app/components/Badge.vue')
  assert.match(run(r, '--list').out, /all: app/)
})

test('`when` says which changes are a suite’s business; others are not its own unknowns', () => {
  const r = recorded({ 'kit.config.mjs': config(", when: ['{app,e2e}/**']") })
  r.write('tools/x.sh', 'echo\n')
  assert.deepEqual(run(r).ran, [])
  change(r, 'app/components/Badge.vue')
  assert.deepEqual(run(r).ran, [`e2e e2e/badge.spec.ts ${ALWAYS} ${OWN}`])
})

test('a spec that differs from the recorded one runs, also after the difference is committed', () => {
  const r = recorded()
  r.write('e2e/billing.spec.ts', '// more steps\n')
  r.git('commit', '-qam', 'more steps')
  r.git('branch', '-qf', 'main')
  change(r, 'app/components/Badge.vue')
  assert.match(run(r, '--list').out, /billing\.spec\.ts/)
})

test('what was uncommitted during the recording is compared too', () => {
  const r = project({ 'app/components/Badge.vue': '<template><SettingsBilling /></template>\n' })
  // The full run happens without the use, which is then put back.
  r.write('app/components/Badge.vue', '<template><p /></template>\n')
  assert.equal(run(r, '--all').code, 0)
  r.git('checkout', '-q', 'app/components/Badge.vue')
  change(r, 'app/components/settings/Billing.vue')
  assert.match(run(r, '--list').out, /badge\.spec\.ts/)
})
