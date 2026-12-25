import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-look.js')

const style = (more: string) => `<style>body{background:#fff;color:#000}${more}</style>`
const PAGES = {
  fine: `${style('')}<h1>Readable</h1><input aria-label="name" style="border:1px solid #555">`,
  // Readable on white, not in the dark theme.
  dusk: `${style('p{color:#000}@media (prefers-color-scheme: dark){body{background:#000}p{color:#333}}')}<p>Only dim at night</p>`,
  faint: `${style('')}<p class="hint" style="color:#ccc">Barely there</p><button disabled style="color:#ccc">Off</button><p style="color:#ccc;opacity:0">Unseen</p>`,
  edge: `${style('')}<input aria-label="pale field" style="border:1px solid #eee">`,
}

function project(screens: (keyof typeof PAGES)[], more = '') {
  const list = screens
    .map(
      (name) =>
        `{ name: '${name}', open: (page) => page.setContent(${JSON.stringify(PAGES[name])}) }`,
    )
    .join(', ')
  const r = repo({
    'package.json': '{}',
    'kit.config.mjs': `export default { screens: { settle: 0, list: [${list}], ${more} } }\n`,
  })
  // The project's own Playwright, as an install would leave it.
  const real = dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json'))
  mkdirSync(join(r.dir, 'node_modules/@playwright'), { recursive: true })
  symlinkSync(real, join(r.dir, 'node_modules/@playwright/test'))
  return r
}

function look(r: ReturnType<typeof project>, ...args: string[]) {
  const out = spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8', timeout: 90_000 })
  return { code: out.status, out: out.stdout + out.stderr }
}

const png = (dir: string, name: string) =>
  readFileSync(join(dir, '.kit-look', name))
    .subarray(1, 4)
    .toString()

test('photographs every screen in both themes and puts them on one sheet', () => {
  const r = project(['fine', 'dusk'])
  const out = look(r)
  assert.equal(out.code, 0, out.out)
  for (const name of ['fine-light.png', 'fine-dark.png', 'dusk-dark.png', 'sheet.png']) {
    assert.equal(png(r.dir, name), 'PNG', name)
  }
})

test('named screens only', () => {
  const r = project(['fine', 'dusk'])
  assert.equal(look(r, 'dusk').code, 0)
  assert.equal(existsSync(join(r.dir, '.kit-look/fine-light.png')), false)
  assert.equal(look(r, 'nope').code, 2)
})

test('--contrast passes what is readable', () => {
  const out = look(project(['fine']), '--contrast')
  assert.equal(out.code, 0, out.out)
})

test('--contrast names faint text, in the theme where it is faint, and not what is disabled or unseen', () => {
  const out = look(project(['dusk', 'faint', 'edge']), '--contrast')
  assert.equal(out.code, 1, out.out)
  assert.match(out.out, /dusk, dark\n\s+text .*Only dim at night/)
  assert.doesNotMatch(out.out, /dusk, light/)
  assert.match(out.out, /faint, light\n\s+text .*Barely there/)
  assert.doesNotMatch(out.out, /"Off"|Unseen/)
  assert.match(out.out, /edge, light\n\s+field edge .*pale field/)
})

test('`ignore` leaves elements out, and `themes` picks the themes', () => {
  const r = project(['faint'], "ignore: '.hint', themes: ['light']")
  assert.equal(look(r, '--contrast').code, 0)
  look(r)
  assert.equal(existsSync(join(r.dir, '.kit-look/faint-dark.png')), false)
})

test('a screen that cannot be reached is a failure, by name', () => {
  const r = project(['fine'], "url: 'http://127.0.0.1:1'")
  r.write(
    'kit.config.mjs',
    "export default { screens: { url: 'http://127.0.0.1:1', list: ['/'] } }\n",
  )
  const out = look(r)
  assert.equal(out.code, 1)
  assert.match(out.out, /✗ \/, light/)
})

test('a chosen folder is not told to ignore its pictures, which may be meant to be committed', () => {
  const r = project(['fine'], "out: 'shots'")
  assert.equal(look(r).code, 0)
  assert.equal(existsSync(join(r.dir, 'shots/fine-light.png')), true)
  assert.equal(existsSync(join(r.dir, 'shots/.gitignore')), false)
})
