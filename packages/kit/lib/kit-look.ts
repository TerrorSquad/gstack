// Visits every screen of the app, in each theme.
//   kit-look [screen...]              photograph them, and put the pictures on one sheet
//   kit-look --contrast [screen...]   measure text and field edges against WCAG; exits 1 when something is too faint
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Screen } from './types.ts'

import { faint } from './audit.ts'
import { loadProject } from './project.ts'

const { values: opt, positionals: asked } = parseArgs({
  options: { contrast: { type: 'boolean' } },
  allowPositionals: true,
})
const { root, config } = await loadProject('kit-look')
const settings = config.screens
if (!settings) {
  console.error('kit-look: no `screens` in kit.config.ts')
  process.exit(2)
}
const {
  url,
  before,
  themes = ['light', 'dark'],
  viewport = { width: 1440, height: 900 },
  scale = 1,
  locale,
  settle = 500,
  launch,
  ignore,
  out = '.kit-look',
} = settings
const all: Screen[] = settings.list.map((s) => (typeof s === 'string' ? { name: s, open: s } : s))
const unknown = asked.filter((name) => !all.some((s) => s.name === name))
if (unknown.length) {
  console.error(
    `kit-look: no such screen: ${unknown.join(', ')}. There are: ${all.map((s) => s.name).join(', ')}`,
  )
  process.exit(2)
}
const screens = asked.length ? all.filter((s) => asked.includes(s.name)) : all

// The project's own Playwright, and so the browser it already has.
const require = createRequire(join(root, 'package.json'))
const { chromium } = require('@playwright/test') as typeof import('@playwright/test')
const browser = await chromium.launch({ args: launch })
const directory = join(root, out)
if (!opt.contrast) mkdirSync(directory, { recursive: true })

const skipped = ['[disabled]', 'nuxt-devtools-frame', '#nuxt-devtools-container', ignore]
  .filter(Boolean)
  .join(', ')
const taken: { name: string; theme: string; file: string }[] = []
let found = 0
let failed = 0

for (const theme of themes) {
  for (const { name, open } of screens) {
    // A context per screen: no screen inherits another's storage or routes.
    const context = await browser.newContext({
      ...(url ? { baseURL: url } : {}),
      colorScheme: theme,
      viewport,
      deviceScaleFactor: scale,
      ...(locale ? { locale } : {}),
      reducedMotion: 'reduce',
    })
    try {
      const page = await context.newPage()
      await before?.(page, theme)
      if (typeof open === 'string') await page.goto(open)
      else await open(page)
      await page.waitForTimeout(settle)
      if (opt.contrast) {
        const lines = await page.evaluate(faint, skipped)
        found += lines.length
        if (lines.length) console.log(`${name}, ${theme}\n  ${lines.join('\n  ')}`)
      } else {
        const file = `${name.replaceAll(/[^\p{L}\p{N}]+/gu, '-').replaceAll(/^-|-$/g, '') || 'home'}-${theme}.png`
        await page.screenshot({ path: join(directory, file) })
        taken.push({ name, theme, file })
      }
    } catch (error) {
      failed++
      console.error(`✗ ${name}, ${theme}: ${(error as Error).message.split('\n')[0]}`)
    }
    await context.close()
  }
}

if (taken.length) {
  const figures = taken.map(({ name, theme, file }) => {
    const image = readFileSync(join(directory, file)).toString('base64')
    return `<figure><img src="data:image/png;base64,${image}"><figcaption>${name}, ${theme}</figcaption></figure>`
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.setContent(`<style>
    body { margin: 16px; display: grid; grid-template-columns: repeat(${Math.min(themes.length * 2, 4)}, 1fr); gap: 16px;
      align-items: start; background: #777; font: 14px system-ui; color: #fff }
    figure { margin: 0 } img { width: 100%; display: block } figcaption { padding-top: 4px }
  </style>`)
  await page.evaluate(
    (html) => document.body.insertAdjacentHTML('beforeend', html),
    figures.join(''),
  )
  // Side by side by screen, not by theme.
  await page.evaluate((count) => {
    const shots = [...document.querySelectorAll('figure')]
    const each = shots.length / count
    shots.forEach(
      (figure, i) => (figure.style.order = String((i % each) * count + Math.floor(i / each))),
    )
  }, themes.length)
  await page.screenshot({ path: join(directory, 'sheet.png'), fullPage: true })
  // Only its own folder: a chosen one may hold pictures that are meant to be committed.
  if (!settings.out) writeFileSync(join(directory, '.gitignore'), '*\n')
  console.log(`${taken.length} pictures and sheet.png in ${out}/`)
}
await browser.close()
if (opt.contrast && !found && !failed) console.log('Nothing too faint.')
if (found || failed) process.exitCode = 1
