import type { Page, TestInfo } from '@playwright/test'

// The Playwright half of the recording: notes which components had code run during each test. It does nothing unless
// `kit-test` asks for it. Works on a build with client source maps, and on any Chromium.
//
//   import { recording } from 'gstack-kit/record'
//   export const test = base.extend({ ...recording })
import { writeFileSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { join } from 'node:path'

/** Source maps read once per worker: a page loads hundreds of scripts, the same ones every test. */
const maps = new Map<string, SourceMap | null>()

async function mapOf(page: Page, url: string) {
  if (!maps.has(url)) {
    const response = await page.request.get(`${url.split('?')[0]}.map`)
    maps.set(url, response.ok() ? new SourceMap(await response.json()) : null)
  }
  return maps.get(url)
}

/** The `.vue` files behind the functions that ran; `blind` when the scripts could not all be traced back. */
async function used(page: Page, baseURL: string) {
  const entries = await page.coverage.stopJSCoverage()
  const files = new Set<string>()
  let blind = false
  let read = 0
  for (const { url, source, functions } of entries) {
    if (!source || !url.startsWith(baseURL) || !url.split('?')[0]!.endsWith('.js')) continue
    // The first "function" is the script itself.
    const ran = functions.slice(1).filter((f) => f.ranges[0]!.count > 0)
    if (!ran.length) continue
    const map = await mapOf(page, url)
    if (!map) {
      blind = true
      continue
    }
    read++
    const lines = [0]
    for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) lines.push(i + 1)
    for (const { ranges } of ran) {
      const at = ranges[0]!.startOffset
      const line = lines.findLastIndex((start) => start <= at)
      const found = map.findEntry(line, at - lines[line]!) as { originalSource?: string }
      if (found.originalSource?.split('?')[0]!.endsWith('.vue')) files.add(found.originalSource)
    }
  }
  return { used: [...files], blind: blind || !read }
}

export const recording = {
  page: async (
    { page }: { page: Page },
    use: (page: Page) => Promise<void>,
    testInfo: TestInfo,
  ) => {
    const dir = process.env.KIT_RECORD_DIR
    // Only Chromium can say what ran.
    if (!dir || !page.coverage) return use(page)
    await page.coverage.startJSCoverage({ resetOnNavigation: false })
    await use(page)
    const ok = testInfo.status === testInfo.expectedStatus
    let seen = { used: [] as string[], blind: true }
    try {
      seen = await used(page, testInfo.project.use.baseURL ?? 'http')
    } catch {
      // A test that closed its page: the record stays blind, and its spec will always run.
    }
    const name = `${testInfo.testId}-${testInfo.retry}.json`
    writeFileSync(join(dir, name), JSON.stringify({ file: testInfo.file, ok, ...seen }))
  },
}
