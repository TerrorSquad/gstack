// Prints a page to PDF as the browser would, for a résumé, an offer, a one-pager:
//   kit-pdf <url or file> <out.pdf> [--pages 2]    --pages fails when it runs over
// Uses the project's Playwright. Paper size and margins are the page's own `@page` rule (default A4).
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { pages: { type: 'string' } },
})
const [from, to] = positionals
if (!from || !to) {
  console.error('usage: kit-pdf <url or file> <out.pdf> [--pages 2]')
  process.exit(2)
}
const require = createRequire(join(process.cwd(), 'package.json'))
const { chromium } = require('@playwright/test') as typeof import('@playwright/test')

const browser = await chromium.launch()
const page = await browser.newPage()
const response = await page.goto(existsSync(from) ? pathToFileURL(resolve(from)).href : from, {
  waitUntil: 'networkidle',
})
if (response && response.status() >= 400) {
  console.error(`kit-pdf: ${from} answered ${response.status()}`)
  process.exit(1)
}
await page.evaluate(() => (globalThis as any).document.fonts.ready)
mkdirSync(dirname(resolve(to)), { recursive: true })
const pdf = await page.pdf({
  path: to,
  format: 'A4',
  preferCSSPageSize: true,
  printBackground: true,
})
await browser.close()

const pages = pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0
if (values.pages && pages > Number(values.pages)) {
  console.error(`kit-pdf: ${to} is ${pages} pages, over ${values.pages}`)
  process.exit(1)
}
console.log(`kit-pdf: ${to}, ${pages} ${pages === 1 ? 'page' : 'pages'}`)
