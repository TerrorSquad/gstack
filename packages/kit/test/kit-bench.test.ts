import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-bench.js')

// Answers after as many ms as `delay.txt` says.
const SERVER = `import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
createServer((req, res) => {
  const delay = Number(readFileSync('delay.txt', 'utf8'))
  setTimeout(() => res.writeHead(req.url === '/nope' ? 404 : 200, { 'content-type': 'text/html' }).end('<h1>hi</h1>'), delay)
}).listen(process.env.PORT)
`

const port = () => 40_000 + Math.floor(Math.random() * 20_000)

function project(settings: string, extra: Record<string, string> = {}) {
  const p = port()
  return repo({
    '.gitignore': 'node_modules\n',
    'package.json': '{}',
    'server.mjs': SERVER,
    'delay.txt': '1',
    'kit.config.ts': `export default { bench: { start: ['node', 'server.mjs'], url: 'http://127.0.0.1:${p}', env: { PORT: '${p}' }, ${settings} } }\n`,
    ...extra,
  })
}

function bench(r: ReturnType<typeof project>, ...args: string[]) {
  const out = spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8', timeout: 90_000 })
  return { code: out.status, out: out.stdout + out.stderr }
}

const history = (dir: string) => JSON.parse(readFileSync(join(dir, 'bench.json'), 'utf8'))

test('times the start and each request, watches memory, and records them', () => {
  const r = project("requests: ['/', '/two'], repeat: 3")
  const out = bench(r)
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /start: \d+ ms/)
  assert.match(out.out, /GET \/two: \d+ ms/)
  assert.match(out.out, /memory peak: \d+ MB/)
  const [run] = history(r.dir)
  assert.ok(run.values['GET /'] >= 0 && run.machine && run.date)
})

test('says what got slower than the last run here; --strict fails on it; --no-record keeps the history', () => {
  const r = project("requests: ['/'], repeat: 3")
  bench(r)
  r.write('delay.txt', '80')
  const out = bench(r, '--no-record')
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /Slower[\s\S]*GET \/: \d+ ms, was \d+/)
  assert.equal(history(r.dir).length, 1)
  assert.equal(bench(r, '--strict').code, 1)
})

test('a request that fails is a failure, and nothing is recorded', () => {
  const r = project("requests: ['/nope']")
  const out = bench(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /\/nope.*404/)
  assert.equal(existsSync(join(r.dir, 'bench.json')), false)
})

test('prepare runs first; a server that dies is said at once', () => {
  const r = project("requests: ['/'], prepare: ['node', 'make.mjs']", {
    'make.mjs':
      "import { writeFileSync } from 'node:fs'\nwriteFileSync('delay.txt', 'x'.repeat(0) + '1')\nconsole.log('prepared')\n",
  })
  assert.match(bench(r).out, /prepared/)
  r.write('server.mjs', 'process.exit(3)\n')
  const out = bench(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /server stopped.*3/)
})

test('pages: paint times and how busy an idle page is, in a real browser', async (t) => {
  const require = createRequire(import.meta.url)
  const { chromium } = require('@playwright/test')
  try {
    await (await chromium.launch()).close()
  } catch {
    return t.skip('no browser installed')
  }
  const r = project("pages: ['/'], settle: 200")
  mkdirSync(join(r.dir, 'node_modules/@playwright'), { recursive: true })
  symlinkSync(
    dirname(require.resolve('@playwright/test/package.json')),
    join(r.dir, 'node_modules/@playwright/test'),
  )
  const out = bench(r)
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /\/ LCP: \d+ ms/)
  assert.match(out.out, /\/ busy when idle: \d+ %/)
})
