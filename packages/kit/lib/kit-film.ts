// Films named scenes of the running app, with a visible pointer and captions, and cuts them into one video:
//   kit-film [scene...]     films those (default: all) into .kit-film/, then cuts every scene filmed so far
//   kit-film --cut          only cuts
// Scenes are `film` in kit.config. The app must be running (see kit-serve). Needs ffmpeg for the cut. With
// `sound: true`, what the page plays through Web Audio is recorded too, and its loudness printed.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'

import { DEVTOOLS } from './devtools.ts'
import { loadProject } from './project.ts'
import { tap } from './tap.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { cut: { type: 'boolean' } },
})
const { root, config } = await loadProject('kit-film')
const film = config.film
const fail = (why: string) => {
  console.error(`kit-film: ${why}`)
  process.exit(2)
}
if (!film?.scenes.length) fail('needs `film: { url, scenes }` in kit.config')
const {
  url,
  scenes,
  size = { width: 1920, height: 1080 },
  sound = false,
  out = '.kit-film',
  before,
  theme,
  locale,
  launch = [],
} = film!
const unknown = positionals.filter((name) => !scenes.some((s) => s.name === name))
if (unknown.length)
  fail(`no such scene: ${unknown.join(', ')}. There are: ${scenes.map((s) => s.name).join(', ')}`)

const directory = join(root, out)
mkdirSync(directory, { recursive: true })
// what is filmed is made again, not committed
writeFileSync(join(directory, '.gitignore'), '*\n')
const at = (name: string) => join(directory, name)

/** Runs in the page, on every navigation: a pointer that can be seen (a headless browser draws none) and the words. */
function overlay({ caption, hide }: { caption?: string; hide?: string }) {
  addEventListener('DOMContentLoaded', () => {
    const add = (style: string, text = '') => {
      const el = document.createElement('div')
      el.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;${style}`
      el.textContent = text
      document.documentElement.append(el)
      return el
    }
    if (hide) {
      const style = document.createElement('style')
      style.textContent = `:is(${hide}) { visibility: hidden !important }`
      document.documentElement.append(style)
    }
    if (caption)
      add(
        'left:50%;bottom:6%;translate:-50%;max-width:90%;width:max-content;padding:.45em 1.1em;border-radius:.5em;' +
          'background:rgb(17 17 17 / .86);color:#fff;font:600 max(14px,2.6vw)/1.35 system-ui,sans-serif;text-align:center',
        caption,
      )
    const dot = add(
      'width:22px;height:22px;margin:-11px;left:-50px;top:-50px;border-radius:50%;' +
        'background:rgb(255 255 255 / .5);border:2px solid #111;transition:scale .12s',
    )
    addEventListener(
      'pointermove',
      (e) => Object.assign(dot.style, { left: `${e.clientX}px`, top: `${e.clientY}px` }),
      true,
    )
    addEventListener('pointerdown', () => (dot.style.scale = '0.65'), true)
    addEventListener('pointerup', () => (dot.style.scale = '1'), true)
  })
}

const ffmpeg = (...args: string[]) =>
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' })

if (!values.cut) {
  // The project's own Playwright, and so the browser it already has.
  const require = createRequire(join(root, 'package.json'))
  const { chromium } = require('@playwright/test') as typeof import('@playwright/test')
  const browser = await chromium.launch({
    args: [...launch, ...(sound ? ['--autoplay-policy=no-user-gesture-required'] : [])],
  })
  // one at a time, or they take each other's frames
  for (const scene of scenes.filter((s) => !positionals.length || positionals.includes(s.name))) {
    const { name, seconds = 5 } = scene
    const context = await browser.newContext({ viewport: size, locale, colorScheme: theme })
    const page = await context.newPage()
    if (!page.screencast) fail('needs Playwright 1.59 or newer')
    await page.addInitScript(overlay, {
      caption: scene.caption,
      hide: [DEVTOOLS, scene.hide].filter(Boolean).join(', '),
    })
    if (sound) await page.addInitScript(tap)
    await before?.(page)
    if (typeof scene.open === 'string') await page.goto(new URL(scene.open, url).href)
    else await scene.open(page)
    await page.evaluate(() => (globalThis as any).document.fonts.ready)

    await page.screencast.start({ path: at(`${name}.webm`), size, quality: 100 })
    const began = Date.now()
    if (sound) await page.evaluate(() => (globalThis as any).heard?.(true))
    await scene.act?.(page)
    await page.waitForTimeout(Math.max(0, began + seconds * 1000 - Date.now()))
    if (scene.still) await page.screenshot({ path: at(`${name}.png`) })
    const heard = sound
      ? ((await page.evaluate(() => (globalThis as any).heard?.(false))) as
          | { after: number; data: string }
          | undefined)
      : undefined
    await page.screencast.stop()
    await context.close()

    rmSync(at(`${name}.audio.webm`), { force: true })
    if (heard?.data) writeFileSync(at(`${name}.audio.webm`), Buffer.from(heard.data, 'base64'))
    writeFileSync(at(`${name}.json`), JSON.stringify({ seconds, after: heard?.after ?? 0 }))
    console.log(`kit-film: ${name} filmed`)
    if (sound) console.log(`kit-film: ${name}  ${loudness(at(`${name}.audio.webm`))}`)
  }
  await browser.close()
}

/** How loud a recording is, as broadcasters measure it. */
function loudness(file: string) {
  if (!existsSync(file)) return 'silent'
  const { stderr = '' } = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    {
      encoding: 'utf8',
    },
  )
  const said = (what: RegExp) => [...stderr.matchAll(what)].at(-1)?.[1] ?? '?'
  return `${said(/I:\s+(-?[\d.]+) LUFS/g)} LUFS, peak ${said(/Peak:\s+(-?[\d.]+|-inf) dBFS/g)} dB`
}

if (spawnSync('ffmpeg', ['-version']).status !== 0) {
  console.log(`kit-film: no ffmpeg, so no cut; the scenes are in ${relative(root, directory)}/`)
  process.exit(0)
}
// each scene to the same kind of file, then joined as they are
const parts = scenes.filter(
  (s) => existsSync(at(`${s.name}.json`)) && existsSync(at(`${s.name}.webm`)),
)
if (!parts.length) fail('nothing filmed yet')
for (const { name } of parts) {
  const { seconds, after } = JSON.parse(readFileSync(at(`${name}.json`), 'utf8'))
  const audio = at(`${name}.audio.webm`)
  const track = existsSync(audio)
    ? ['-itsoffset', String(after), '-i', audio]
    : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
  // the last frame stays if the picture ran short, silence if the sound did
  const picture = `fps=30,tpad=stop_mode=clone:stop_duration=${seconds},scale=${size.width}:${size.height},setsar=1`
  const flags = [
    `-vf ${picture} -af aresample=48000:async=1:first_pts=0,apad -map 0:v -map 1:a -t ${seconds}`,
    '-c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -ar 48000 -ac 2',
  ]
  ffmpeg('-i', at(`${name}.webm`), ...track, ...flags.join(' ').split(' '), at(`${name}.mp4`))
}
writeFileSync(at('cut.txt'), parts.map((s) => `file '${s.name}.mp4'`).join('\n'))
ffmpeg(
  '-f',
  'concat',
  '-safe',
  '0',
  '-i',
  at('cut.txt'),
  '-c',
  'copy',
  '-movflags',
  '+faststart',
  at('film.mp4'),
)
console.log(`kit-film: ${relative(root, at('film.mp4'))} (${parts.map((s) => s.name).join(', ')})`)
