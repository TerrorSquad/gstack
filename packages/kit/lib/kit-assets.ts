// The pictures a web project needs, from its own two sources:
//   public/favicon.svg -> favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png
//   og-card.html       -> og.png (1200x630), the image shown where a link is shared
// Paths are set with `assets` in kit.config. Uses the project's Playwright.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { loadProject } from './project.ts'

const { root, config } = await loadProject('kit-assets')
const {
  icon = 'public/favicon.svg',
  out = 'public',
  card = 'og-card.html',
  background = '#fff',
} = config.assets ?? {}

if (!existsSync(join(root, icon))) {
  console.error(`kit-assets: no icon at ${icon}`)
  process.exit(2)
}
const require = createRequire(resolve(root, 'package.json'))
const { chromium } = require('@playwright/test') as typeof import('@playwright/test')

const svg = `data:image/svg+xml;base64,${readFileSync(join(root, icon)).toString('base64')}`
const browser = await chromium.launch()
const page = await browser.newPage()

async function draw(size: number, on?: string) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<body style="margin:0;background:${on ?? 'transparent'}"><img src="${svg}" style="display:block;width:${size}px;height:${size}px"></body>`,
  )
  return page.screenshot({ omitBackground: !on })
}

/** An .ico is a list of pictures; each may be a PNG as it is. */
function ico(images: { size: number; data: Buffer }[]) {
  const head = Buffer.alloc(6 + images.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, data }, i) => {
    const at = 6 + i * 16
    head.writeUInt8(size, at)
    head.writeUInt8(size, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(data.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([head, ...images.map((image) => image.data)])
}

mkdirSync(join(root, out), { recursive: true })
const write = (name: string, data: Buffer) => {
  writeFileSync(join(root, out, name), data)
  console.log(`kit-assets: ${relative(root, join(root, out, name))}`)
}

const small = []
for (const size of [16, 32, 48]) small.push({ size, data: await draw(size) })
write('favicon.ico', ico(small))
write('apple-touch-icon.png', await draw(180, background))
write('icon-192.png', await draw(192))
write('icon-512.png', await draw(512))

if (existsSync(join(root, card))) {
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.goto(pathToFileURL(join(root, card)).href, { waitUntil: 'networkidle' })
  await page.evaluate(() => (globalThis as any).document.fonts.ready)
  write('og.png', await page.screenshot())
} else {
  console.log(`kit-assets: no ${card}, so no social image`)
}
await browser.close()
