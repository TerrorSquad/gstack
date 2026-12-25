import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { request } from 'node:http'
import { join } from 'node:path'
import { after, test } from 'node:test'

import { tempDir } from '../lib/tmp.ts'
import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-static.js')

// fetch() tidies `..` away before sending; this sends the path as written.
const raw = (port: number, path: string) =>
  new Promise<number>((done) => request({ port, path }, (r) => done(r.statusCode!)).end())

test('serves a folder under a prefix, and nothing outside it', async () => {
  const r = repo({
    'secret.txt': 'no',
    'dist/index.html': '<p>home</p>',
    'dist/about/index.html': '<p>about</p>',
    'dist/a b.js': 'x',
  })
  const server = spawn('node', [BIN, 'dist', '--base', '/game/', '--port', '4395'], { cwd: r.dir })
  after(() => server.kill())
  await once(server.stdout, 'data')
  const get = async (path: string) => {
    const res = await fetch(`http://127.0.0.1:4395${path}`)
    return [res.status, res.headers.get('content-type'), await res.text()]
  }
  assert.deepEqual(await get('/game/'), [200, 'text/html; charset=utf-8', '<p>home</p>'])
  assert.deepEqual((await get('/game/about/'))[2], '<p>about</p>')
  assert.deepEqual(await get('/game/a%20b.js'), [200, 'text/javascript; charset=utf-8', 'x'])
  assert.equal((await get('/index.html'))[0], 404)
  assert.equal(await raw(4395, '/game/../secret.txt'), 403)
  assert.equal(await raw(4395, '/game/%2e%2e%2fsecret.txt'), 403)
  assert.equal(await raw(4395, '/game/%zz'), 400)
})

test('a temporary folder is gone when its process ends', async () => {
  const file = join(import.meta.dirname, '../lib/tmp.ts')
  const child = spawn('node', [
    '-e',
    `import('${file}').then((m) => { const d = m.tempDir('kit-t-'); require('node:fs').writeFileSync(d + '/f', ''); console.log(d) })`,
  ])
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  await once(child, 'exit')
  const { existsSync } = await import('node:fs')
  assert.match(out, /kit-t-/)
  assert.equal(existsSync(out.trim()), false)
  assert.ok(tempDir('kit-t-'))
})
