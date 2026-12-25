import type { AddressInfo } from 'node:net'

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-keep-assets.js')

// The live site: a page, the files it speaks of, and what those speak of in turn. Unknown paths get the page back, as a
// single-page app's host does.
const LIVE: Record<string, string> = {
  '/_nuxt/AAAAAAAA.js':
    'import("./room-BBBBBBBB.js"); "./SameCCCC.js"; "missing-EEEEEEEE.js"; "other.config.js"',
  '/_nuxt/room-BBBBBBBB.js': 'new URL("wood-DDDDDDDD.webp"); "AAAAAAAA.js"',
  '/_nuxt/SameCCCC.js': 'the live one',
  '/_nuxt/wood-DDDDDDDD.webp': 'picture',
}
const PAGE = '<script src="/_nuxt/AAAAAAAA.js"></script>'
const server = createServer((req, res) => {
  const body = LIVE[req.url!]
  if (req.url === '/gone') return void res.writeHead(503).end()
  res
    .writeHead(200, { 'content-type': body === undefined ? 'text/html' : 'text/javascript' })
    .end(body ?? PAGE)
})
let site = ''
before(async () => {
  server.listen(0)
  await once(server, 'listening')
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
})
after(() => server.close())

/** Not `spawnSync`: the server above has to keep answering. */
async function keep(dir: string, ...args: string[]) {
  const child = spawn('node', [BIN, ...args], { cwd: dir })
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  child.stderr.on('data', (d) => (out += d))
  const [code] = await once(child, 'close')
  return { code, out }
}

test('brings over every file the live page can still ask for, and leaves the new build’s own', async () => {
  const r = repo({ '.output/public/_nuxt/SameCCCC.js': 'the new one' })
  const out = await keep(r.dir, site, '--into', '.output/public/_nuxt')
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /kept 3 files/)
  const read = (name: string) => readFileSync(join(r.dir, '.output/public/_nuxt', name), 'utf8')
  assert.match(read('AAAAAAAA.js'), /room/)
  assert.equal(read('wood-DDDDDDDD.webp'), 'picture')
  assert.equal(read('SameCCCC.js'), 'the new one')
  // A name that is no file gets the app's page back, which is not that file.
  assert.equal(existsSync(join(r.dir, '.output/public/_nuxt/missing-EEEEEEEE.js')), false)
})

test('fails when the live site does not answer, or there is no build to add to', async () => {
  const r = repo({ 'dist/assets/x.txt': '' })
  assert.equal((await keep(r.dir, `${site}gone`, '--into', 'dist/assets')).code, 1)
  assert.equal((await keep(r.dir, site, '--into', 'nowhere')).code, 2)
  assert.equal((await keep(r.dir, site)).code, 2)
})
