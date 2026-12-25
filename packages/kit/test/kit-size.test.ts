import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-size.js')

// Random bytes written as base64 gzip back to about their own length: kb(10) measures about 10 KB.
const kb = (n: number) => randomBytes(n * 1024).toString('base64')
const PAGE =
  '<!DOCTYPE html><script src="/assets/main-AbCd1234.js"></script><link href="/assets/main-AbCd1234.css">'

/** A repository with a built site in dist/ and `size` as given. */
function built(settings: string, extra: Record<string, string> = {}) {
  return repo({
    '.gitignore': 'dist\n',
    'kit.config.ts': `export default { size: ${settings} }\n`,
    'dist/index.html': PAGE,
    'dist/assets/main-AbCd1234.js': kb(10),
    'dist/assets/main-AbCd1234.css': kb(2),
    'dist/assets/desk-AbCd1234.js': kb(30),
    'dist/assets/other-AbCd1234.js': kb(5),
    ...extra,
  })
}

function size(r: ReturnType<typeof built>) {
  const out = spawnSync('node', [BIN], { cwd: r.dir, encoding: 'utf8' })
  return { code: out.status, out: out.stdout + out.stderr }
}

test('initial: what the first page loads, together and gzipped', () => {
  const ok = size(built("{ budgets: [{ name: 'first load', initial: true, total: 20 }] }"))
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /first load: 9\.\d KB|first load: 1\d\.\d KB/)
  const over = size(built("{ budgets: [{ name: 'first load', initial: true, total: 5 }] }"))
  assert.equal(over.code, 1)
  assert.match(over.out, /first load.*past its 5 KB/)
})

test('each: every file on its own, and the first rule that matches a file is its rule', () => {
  const rules =
    "[{ name: 'desk', files: 'assets/desk-*.js', each: 40 }, { name: 'chunks', files: 'assets/*.js', each: 20 }]"
  const ok = size(built(`{ budgets: ${rules} }`))
  assert.equal(ok.code, 0, ok.out)
  const over = size(built(`{ budgets: ${rules} }`, { 'dist/assets/big-AbCd1234.js': kb(25) }))
  assert.equal(over.code, 1)
  assert.match(over.out, /chunks.*big-AbCd1234\.js.*past its 20 KB/)
  assert.doesNotMatch(over.out, /desk-AbCd1234\.js.*past/)
})

test('warn: says so and still passes; gzip: false counts the bytes on disk', () => {
  const r = built(
    "{ budgets: [{ name: 'js', files: 'assets/*.js', warn: 30, total: 100, gzip: false }] }",
    {
      'dist/assets/main-AbCd1234.js': 'x'.repeat(10 * 1024),
      'dist/assets/desk-AbCd1234.js': 'x'.repeat(30 * 1024),
      'dist/assets/other-AbCd1234.js': 'x'.repeat(5 * 1024),
    },
  )
  const out = size(r)
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /js: 45\.0 KB/)
  assert.match(out.out, /past 30 KB/)
})

test('a wider rule with every file already taken is not an empty one', () => {
  const out = size(
    built(
      "{ budgets: [{ name: 'all', files: 'assets/*.js', each: 40 }, { name: 'rest', files: 'assets/*.js', each: 1 }] }",
    ),
  )
  assert.equal(out.code, 0, out.out)
})

test('never: a pattern that must not reach the first load', () => {
  const out = size(
    built("{ budgets: [{ name: 'first', initial: true, never: /SECRETCARD/ }] }", {
      'dist/assets/main-AbCd1234.js': 'x = "SECRETCARD"',
    }),
  )
  assert.equal(out.code, 1)
  assert.match(out.out, /main-AbCd1234\.js.*SECRETCARD/)
})

test('nothing to measure is a failure, not a pass', () => {
  for (const [rules, say] of [
    ["[{ name: 'gone', files: 'assets/nope-*.js', total: 1 }]", /gone: no file matches/],
    ["[{ name: 'first', initial: true, total: 100 }]", /index\.html loads no file/],
  ] as const) {
    const out = size(
      built(`{ budgets: ${rules} }`, { 'dist/index.html': '<!DOCTYPE html>Redirecting...' }),
    )
    assert.equal(out.code, 1, out.out)
    assert.match(out.out, say)
  }
  const unbuilt = size(
    repo({ 'kit.config.ts': "export default { size: { dir: 'nowhere', budgets: [] } }\n" }),
  )
  assert.equal(unbuilt.code, 1)
  assert.match(unbuilt.out, /nowhere.*build first/)
})

test('a server-rendered build has no page, and total budgets do not need one', () => {
  const r = built("{ budgets: [{ name: 'js', files: 'assets/*.js', total: 100 }] }")
  rmSync(join(r.dir, 'dist/index.html'))
  assert.equal(size(r).code, 0, size(r).out)
  r.write(
    'kit.config.ts',
    "export default { size: { budgets: [{ name: 'first', initial: true, total: 100 }] } }\n",
  )
  assert.match(size(r).out, /index\.html is not there/)
})
