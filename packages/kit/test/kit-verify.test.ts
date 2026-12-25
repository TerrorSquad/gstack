import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-verify.js')

const node = (code: string) => JSON.stringify(`node -e "${code}"`)
function verify(steps: string, serve = '') {
  const r = repo({ 'kit.config.mjs': `export default { verify: [${steps}], ${serve} }\n` })
  const out = spawnSync('node', [BIN], { cwd: r.dir, encoding: 'utf8', timeout: 60_000 })
  return { r, ...out }
}
const touch = (name: string) => `require('node:fs').writeFileSync('${name}', '')`
// passes only if the other step of its group is running at the same time
const meet = (me: string, other: string) =>
  `${touch(me)}; const t = Date.now(); while (!require('node:fs').existsSync('${other}')) if (Date.now() - t > 5000) process.exit(1)`

test('runs the steps in order and stops at the first that fails', () => {
  const out = verify(`${node(touch('one'))}, 'exit 7', ${node(touch('three'))}`)
  assert.equal(out.status, 1)
  assert.ok(existsSync(join(out.r.dir, 'one')))
  assert.ok(!existsSync(join(out.r.dir, 'three')))
  assert.match(out.stdout + out.stderr, /FAILED/)
})

test('runs a group side by side and shows what the failing one printed', () => {
  const ok = verify(`[${node(meet('a', 'b'))}, ${node(meet('b', 'a'))}]`)
  assert.equal(ok.status, 0, ok.stdout + ok.stderr)
  assert.match(ok.stdout, /green/)
  const bad = verify(`['echo fine-output', 'echo broken-here && exit 1']`)
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /broken-here/)
})

test('serves a build for the steps that ask for it', () => {
  const url = 'http://127.0.0.1:4390/'
  const server = `require('node:http').createServer((q, s) => s.end('served')).listen(4390)`
  const ask = `fetch('${url}').then((r) => r.text()).then((t) => process.exit(t === 'served' ? 0 : 1))`
  const out = verify(
    `{ serve: 'build', run: [${node(ask)}] }, ${node(`fetch('${url}').then(() => process.exit(1), () => {})`)}`,
    `serve: { build: { run: ${JSON.stringify(`node -e "${server}"`)}, url: '${url}' } }`,
  )
  assert.equal(out.status, 0, out.stdout + out.stderr)
})
