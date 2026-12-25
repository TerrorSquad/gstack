import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { repo } from './repo.ts'

const BIN = join(import.meta.dirname, '../bin/kit-film.js')
const skip = spawnSync('ffmpeg', ['-version']).status !== 0 && 'needs ffmpeg'

const PAGE = (colour: string, more = '') =>
  `<!doctype html><body style="margin:0;height:100vh;background:${colour}">${more}</body>`
// a tone from the moment the page is up, the way a game's music is
const TONE = `<script>const c = new AudioContext(); const o = c.createOscillator(); o.connect(c.destination); o.start()</script>`

function project(film: string, files: Record<string, string>) {
  const r = repo({ 'package.json': '{}', ...files })
  r.write(
    'kit.config.mjs',
    `export default { film: { url: '${pathToFileURL(r.dir).href}/', size: { width: 320, height: 180 }, ${film} } }\n`,
  )
  const real = dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json'))
  mkdirSync(join(r.dir, 'node_modules/@playwright'), { recursive: true })
  symlinkSync(real, join(r.dir, 'node_modules/@playwright/test'))
  const run = (...args: string[]) =>
    spawnSync('node', [BIN, ...args], { cwd: r.dir, encoding: 'utf8', timeout: 120_000 })
  return { r, run, at: (path: string) => join(r.dir, '.kit-film', path) }
}

/** The colour of one dot of a picture or of a video at a time. */
const dot = (file: string, x: number, y: number, at = 0) => [
  ...execFileSync(
    'ffmpeg',
    `-v error -ss ${at} -i ${file} -vf format=rgb24,crop=1:1:${x}:${y} -frames:v 1 -f rawvideo -pix_fmt rgb24 -`.split(
      ' ',
    ),
  ),
]
const seconds = (file: string) =>
  Number(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file,
    ]),
  )
const near = (got: number[], want: number[]) =>
  assert.ok(
    got.every((v, i) => Math.abs(v - want[i]!) < 60),
    `${got} is not ${want}`,
  )

test('films each scene, with its caption and a still, and cuts them in order', { skip }, () => {
  const p = project(
    `scenes: [
      { name: 'red', open: 'red.html', seconds: 2, caption: 'Red', still: true, hide: 'h1' },
      { name: 'blue', open: 'blue.html', seconds: 1.5, act: (page) => page.mouse.move(40, 40) },
    ]`,
    {
      'red.html': PAGE(
        '#f00',
        // the second is what Nuxt's dev tools put on every page of a dev server
        '<h1 style="background:#000">away</h1><devframes-onboard style="position:fixed;left:0;top:100px;width:60px;height:60px;display:block;background:#000"></devframes-onboard>',
      ),
      'blue.html': PAGE('#00f'),
    },
  )
  const out = p.run()
  assert.equal(out.status, 0, out.stdout + out.stderr)
  near(dot(p.at('red.png'), 5, 5), [255, 0, 0])
  // hidden on camera
  near(dot(p.at('red.png'), 20, 30), [255, 0, 0])
  near(dot(p.at('red.png'), 30, 120), [255, 0, 0])
  // the caption's dark box, low in the middle
  assert.ok(dot(p.at('red.png'), 160, 160)[0]! < 200)
  assert.ok(Math.abs(seconds(p.at('film.mp4')) - 3.5) < 0.4, String(seconds(p.at('film.mp4'))))
  near(dot(p.at('film.mp4'), 5, 5, 0.5), [255, 0, 0])
  near(dot(p.at('film.mp4'), 5, 5, 3), [0, 0, 255])
  // one scene again; the cut keeps the other as it was
  p.r.write('blue.html', PAGE('#0f0'))
  assert.equal(p.run('blue').status, 0)
  near(dot(p.at('film.mp4'), 5, 5, 0.5), [255, 0, 0])
  near(dot(p.at('film.mp4'), 5, 5, 3), [0, 255, 0])
  assert.equal(p.run('green').status, 2)
})

test('records what the page plays, and says how loud it is', { skip }, () => {
  const p = project(`sound: true, scenes: [{ name: 'tone', open: 'tone.html', seconds: 3 }]`, {
    'tone.html': PAGE('#fff', TONE),
  })
  const out = p.run()
  assert.equal(out.status, 0, out.stdout + out.stderr)
  assert.match(out.stdout, /tone\s.*-?[\d.]+ LUFS/)
  const said = spawnSync(
    'ffmpeg',
    ['-i', p.at('film.mp4'), '-af', 'volumedetect', '-f', 'null', '-'],
    {
      encoding: 'utf8',
    },
  ).stderr
  assert.ok(Number(/max_volume: (-?[\d.]+)/.exec(said)?.[1]) > -30, said)
})
