// A monkey walk over a running app: seeded random clicking and typing, so a walk that broke something can be walked
// again. `monkey` fails at the first error the page shows; `soak` walks longer and fails when memory keeps growing.
import { DEVTOOLS } from './devtools.ts'

// @ts-ignore: the project's own Playwright; the package stays usable without it
type Page = import('@playwright/test').Page

export interface Walk {
  /** The same seed against the same app walks the same way. Default 1. */
  seed?: number
  /** Default 200. */
  steps?: number
  /** CSS selector of what never to touch, besides `[data-monkey=skip]`: a sign-out or delete button. */
  skip?: string
  /** Console errors that are expected. */
  allow?: RegExp
}

const TARGETS =
  'a[href], button, input, textarea, select, summary, [role=button], [role=tab], [role=menuitem], ' +
  '[role=checkbox], [role=switch], [role=option], [tabindex]:not([tabindex="-1"])'

// What people type when they are not being careful.
const TYPED = [
  'a',
  'Marko Marković',
  '',
  ' ',
  '0',
  '-1',
  '1e309',
  '<b>x</b>',
  '"\';--',
  '🙂'.repeat(20),
  'x'.repeat(2000),
]

/** mulberry32: a small generator with a seed, which Math.random does not take. */
function random(seed: number) {
  let a = seed >>> 0
  return (n: number) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n) | 0
  }
}

/** Marks what can be used now and describes it; the mark is how it is found again. */
function targets({ selector, skip }: { selector: string; skip: string }) {
  for (const old of document.querySelectorAll('[data-monkey-i]'))
    old.removeAttribute('data-monkey-i')
  const found: { kind: string; name: string; options: number }[] = []
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height || el.matches(':disabled') || el.closest(skip)) continue
    if (getComputedStyle(el).visibility === 'hidden') continue
    // another site, another tab, a download or mail: not this app
    if (
      el instanceof HTMLAnchorElement &&
      (el.origin !== location.origin || el.target === '_blank' || el.hasAttribute('download'))
    )
      continue
    const input = el instanceof HTMLInputElement ? el.type : ''
    if (input === 'file' || input === 'hidden') continue
    el.dataset.monkeyI = String(found.length)
    const kind =
      el instanceof HTMLSelectElement
        ? 'select'
        : el instanceof HTMLTextAreaElement ||
            (/^(text|email|password|search|tel|url|number|)$/.test(input) &&
              el instanceof HTMLInputElement)
          ? 'type'
          : el.tagName === 'INPUT'
            ? input
            : (el.getAttribute('role') ?? el.tagName.toLowerCase())
    const name = (
      el.getAttribute('aria-label') ||
      el.textContent ||
      el.getAttribute('name') ||
      el.id ||
      ''
    ).trim()
    found.push({
      kind,
      name: name.slice(0, 40),
      options: el instanceof HTMLSelectElement ? el.options.length : 0,
    })
  }
  return found
}

/** Listens for what counts as broken; `check` throws it. */
function watch(page: Page, allow: RegExp | undefined) {
  const broken: string[] = []
  const onError = (e: Error) => broken.push(`the page threw: ${e.message}`)
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() === 'error' && !allow?.test(m.text())) broken.push(`console error: ${m.text()}`)
  }
  const onResponse = (r: { status(): number; url(): string }) => {
    if (r.status() >= 500) broken.push(`${r.status()} from ${r.url()}`)
  }
  const onDialog = (d: { dismiss(): Promise<void> }) => void d.dismiss()
  page
    .on('pageerror', onError)
    .on('console', onConsole)
    .on('response', onResponse)
    .on('dialog', onDialog)
  return {
    broken,
    stop: () =>
      page
        .off('pageerror', onError)
        .off('console', onConsole)
        .off('response', onResponse)
        .off('dialog', onDialog),
  }
}

async function walk(
  page: Page,
  pick: (n: number) => number,
  count: number,
  how: Walk,
  log: string[],
) {
  const home = page.url()
  const { origin } = new URL(home)
  const skip = ['[data-monkey=skip]', DEVTOOLS, how.skip].filter(Boolean).join(', ')
  const seen = watch(page, how.allow)
  const fail = (step: number) => {
    throw new Error(
      `monkey walk, seed ${how.seed ?? 1}, step ${step}: ${seen.broken.join('; ')}\n${log.slice(-10).join('\n')}`,
    )
  }
  try {
    for (let step = 1; step <= count; step++) {
      const found = await page.evaluate(targets, { selector: TARGETS, skip }).catch(() => [])
      const roll = pick(20)
      // Now and then what a person does without aiming at anything. Nothing to aim at: go back.
      if (!found.length || roll === 0) {
        log.push(`${step}. go back`)
        // only within the app: further back is a reload, which would empty what a soak is measuring
        const inside = await page
          .evaluate(() => (globalThis as any).navigation?.canGoBack)
          .catch(() => false)
        if (inside) await page.goBack({ timeout: 3000 }).catch(() => {})
      } else if (roll === 1) {
        const key = ['Escape', 'Enter', 'Tab'][pick(3)]!
        log.push(`${step}. press ${key}`)
        await page.keyboard.press(key)
      } else {
        const i = pick(found.length)
        const target = found[i]!
        const el = page.locator(`[data-monkey-i="${i}"]`)
        // covered or gone by now: the next step looks again
        const quickly = { timeout: 1000 }
        if (target.kind === 'type') {
          const text = TYPED[pick(TYPED.length)]!
          log.push(`${step}. type ${JSON.stringify(text.slice(0, 20))} into "${target.name}"`)
          await el.fill(text, quickly).catch(() => {})
        } else if (target.kind === 'select') {
          const option = pick(target.options || 1)
          log.push(`${step}. select option ${option} of "${target.name}"`)
          await el.selectOption({ index: option }, quickly).catch(() => {})
        } else {
          log.push(`${step}. click ${target.kind} "${target.name}"`)
          await el.click(quickly).catch(() => {})
        }
      }
      // let what the step started happen
      await page.waitForTimeout(20)
      // strayed to another site, or to a blank page: back to where the walk began
      const url = page.url()
      if (url !== home && (url === 'about:blank' || new URL(url).origin !== origin))
        await page.goto(home, { waitUntil: 'domcontentloaded' })
      if (seen.broken.length) fail(step)
    }
  } finally {
    seen.stop()
  }
}

/** Walks the page as it is now. Returns the steps taken. */
export async function monkey(page: Page, how: Walk = {}): Promise<string[]> {
  const log: string[] = []
  await walk(page, random(how.seed ?? 1), how.steps ?? 200, how, log)
  return log
}

export interface Soak extends Walk {
  /** How many times to walk `steps` steps. The first is warm-up and is not measured. Default 8. */
  rounds?: number
  /** How much more the page may hold at the end than after warm-up. */
  grow?: { heapMB?: number; nodes?: number; listeners?: number }
}

/** A long walk without reloading, which fails when what the page holds keeps growing. Chromium only. */
export async function soak(page: Page, how: Soak = {}) {
  const cdp = await page.context().newCDPSession(page)
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
    return { heapMB: usedSize / 1e6, nodes, listeners: jsEventListeners }
  }
  const limit = { heapMB: 20, nodes: 3000, listeners: 500, ...how.grow }
  const pick = random(how.seed ?? 1)
  const rounds = how.rounds ?? 8
  const log: string[] = []
  await walk(page, pick, how.steps ?? 50, how, log)
  const start = await measure()
  for (let round = 1; round < rounds; round++) await walk(page, pick, how.steps ?? 50, how, log)
  const end = await measure()
  await cdp.detach()
  const grown = (Object.keys(limit) as (keyof typeof limit)[]).filter(
    (k) => end[k] - start[k] > limit[k],
  )
  if (grown.length)
    throw new Error(
      `soak, seed ${how.seed ?? 1}: the page grew in ${grown.map((k) => `${k} (${Math.round(start[k])} to ${Math.round(end[k])}, allowed +${limit[k]})`).join(', ')}`,
    )
  return { start, end }
}
