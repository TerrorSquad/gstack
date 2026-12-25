import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-serve.js')

// A server that answers with what it was given in the environment, and notes that it started.
const SERVER = `
const { appendFileSync } = require('node:fs')
const { createServer } = require('node:http')
appendFileSync('starts', 'x')
createServer((req, res) => res.end(process.env.GREETING ?? '')).listen(Number(process.argv[2]))
`
let next = 4310
function project(more = '') {
  const port = next++
  const url = `http://127.0.0.1:${port}/`
  const r = repo({
    '.gitignore': 'node_modules\n',
    'server.cjs': SERVER,
    'kit.config.mjs': `export default { serve: { app: { run: 'node server.cjs ${port}', url: '${url}', env: { GREETING: 'hello' }, wait: 20${more} } } }\n`,
  })
  const run = (...args: string[]) =>
    spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8', timeout: 60_000 })
  after(() => run('stop', 'app'))
  return { r, run, url }
}
const answers = async (url: string) =>
  fetch(url).then(
    (r) => r.text(),
    () => null,
  )
const ASK = (url: string) => [
  'node',
  '-e',
  `fetch('${url}').then((r) => r.text()).then(console.log)`,
]

test('starts the server, runs the command against it, stops it, and passes the exit code on', async () => {
  const { run, url } = project()
  const out = run('app', '--', ...ASK(url))
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /hello/)
  assert.equal(await answers(url), null)
  assert.equal(run('app', '--', 'node', '-e', 'process.exit(3)').status, 3)
})

test('start leaves it running, a second start replaces it, stop ends it', async () => {
  const { r, run, url } = project()
  assert.equal(run('start', 'app').status, 0)
  assert.equal(await answers(url), 'hello')
  assert.equal(run('start', 'app').status, 0)
  assert.equal(readFileSync(join(r.dir, 'starts'), 'utf8'), 'xx')
  assert.equal(run('stop', 'app').status, 0)
  assert.equal(await answers(url), null)
})

test('refuses to use a server it did not start, which could be serving old code', async () => {
  const { r, run, url } = project()
  const other = project()
  assert.equal(other.run('start', 'app').status, 0)
  r.write(
    'kit.config.mjs',
    `export default { serve: { app: { run: 'node server.cjs 1', url: '${other.url}' } } }\n`,
  )
  const out = run('start', 'app')
  assert.equal(out.status, 1)
  assert.match(out.stderr, /already answers/)
  assert.equal(await answers(other.url), 'hello')
  void url
})

test('says what the server printed when it dies before answering', () => {
  const { r, run } = project()
  r.write('server.cjs', 'console.error("no database"); process.exit(1)')
  const out = run('start', 'app')
  assert.equal(out.status, 1)
  assert.match(out.stderr, /no database/)
})

test('clears the named folders before starting', () => {
  const { r, run } = project(", clear: ['cache']")
  r.write('cache/stale', 'old')
  assert.equal(run('start', 'app').status, 0)
  assert.equal(existsSync(join(r.dir, 'cache')), false)
})
