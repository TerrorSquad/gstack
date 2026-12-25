import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-assets.js')

// a red dot on nothing, so the corners are see-through
const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#f00"/></svg>'

function project(files: Record<string, string>) {
  const r = repo({ 'package.json': '{}', 'kit.config.mjs': 'export default {}\n', ...files })
  const real = dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json'))
  mkdirSync(join(r.dir, 'node_modules/@playwright'), { recursive: true })
  symlinkSync(real, join(r.dir, 'node_modules/@playwright/test'))
  const run = () => spawnSync('node', [BIN], { cwd: r.dir, encoding: 'utf8', timeout: 60_000 })
  return { r, run, read: (path: string) => readFileSync(join(r.dir, path)) }
}

/** Width, height and the first pixel (r, g, b, alpha) of a PNG. */
function png(data: Buffer) {
  assert.equal(data.subarray(1, 4).toString(), 'PNG')
  const alpha = data[25] === 6
  const chunks: Buffer[] = []
  for (let at = 8; at < data.length; at += data.readUInt32BE(at) + 12)
    if (data.subarray(at + 4, at + 8).toString() === 'IDAT')
      chunks.push(data.subarray(at + 8, at + 8 + data.readUInt32BE(at)))
  // the first pixel of the first row is stored as it is, whatever the row's filter
  const row = inflateSync(Buffer.concat(chunks))
  return {
    size: [data.readUInt32BE(16), data.readUInt32BE(20)],
    corner: [row[1], row[2], row[3], alpha ? row[4] : 255],
  }
}

test('makes the web icons and the social image from the project’s own files', () => {
  const p = project({
    'public/favicon.svg': ICON,
    'og-card.html': '<body style="margin:0;background:#0f0;height:100vh"><h1>Name</h1></body>',
  })
  const out = p.run()
  assert.equal(out.status, 0, out.stderr)
  assert.deepEqual(png(p.read('public/icon-192.png')), { size: [192, 192], corner: [0, 0, 0, 0] })
  assert.deepEqual(png(p.read('public/icon-512.png')).size, [512, 512])
  // iOS paints see-through black, so this one is on white
  assert.deepEqual(png(p.read('public/apple-touch-icon.png')), {
    size: [180, 180],
    corner: [255, 255, 255, 255],
  })
  assert.deepEqual(png(p.read('public/og.png')), { size: [1200, 630], corner: [0, 255, 0, 255] })
  const ico = p.read('public/favicon.ico')
  assert.deepEqual([ico.readUInt16LE(2), ico.readUInt16LE(4)], [1, 3])
  for (const [i, size] of [16, 32, 48].entries()) {
    const entry = 6 + i * 16
    assert.equal(ico[entry], size)
    const image = ico
      .subarray(ico.readUInt32LE(entry + 12))
      .subarray(0, ico.readUInt32LE(entry + 8))
    assert.deepEqual(png(image).size, [size, size])
  }
})

test('takes other places from kit.config, and does without a card', () => {
  const p = project({
    'art/mark.svg': ICON,
    'kit.config.mjs':
      "export default { assets: { icon: 'art/mark.svg', out: 'static', background: '#00f' } }\n",
  })
  const out = p.run()
  assert.equal(out.status, 0, out.stderr)
  assert.deepEqual(png(p.read('static/apple-touch-icon.png')).corner, [0, 0, 255, 255])
  assert.ok(!existsSync(join(p.r.dir, 'static/og.png')))
  assert.match(out.stdout, /no og-card\.html/)
})

test('says which icon it could not find', () => {
  const out = project({}).run()
  assert.equal(out.status, 2)
  assert.match(out.stderr, /public\/favicon\.svg/)
})
