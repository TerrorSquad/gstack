import type { Browser, Page } from '@playwright/test'

import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { monkey, soak } from '../lib/monkey.ts'

const { chromium } = await import('@playwright/test')
let browser: Browser
before(async () => (browser = await chromium.launch()))
after(() => browser.close())

/** A page of its own at a made-up address, so links and origins behave. */
async function open(body: string): Promise<Page> {
  const page = await browser.newPage()
  await page.route('**/*', (route) =>
    route.request().url().startsWith('http://app.test/')
      ? route.fulfill({ contentType: 'text/html', body })
      : route.fulfill({ contentType: 'text/html', body: '<p>elsewhere</p>' }),
  )
  await page.goto('http://app.test/')
  return page
}

const CLEAN = `<button id="a">one</button><button id="b">two</button><input id="c" aria-label="name">
<select id="d" aria-label="kind"><option>x</option><option>y</option></select><input type="checkbox" id="e" aria-label="ok">
<a href="https://other.test/">away</a><button data-monkey="skip" onclick="window.touched = true">never</button>
<button class="danger" onclick="window.touched = true">delete all</button>
<devframes-onboard><button onclick="window.touched = true">dev tool</button></devframes-onboard>`

test('walks a healthy page, the same way for the same seed', async () => {
  const walk = async (seed: number) => {
    const page = await open(CLEAN)
    const steps = await monkey(page, { seed, steps: 40, skip: '.danger' })
    assert.equal(await page.evaluate(() => 'touched' in window), false)
    assert.ok(page.url().startsWith('http://app.test/'))
    await page.close()
    return steps
  }
  const first = await walk(3)
  assert.equal(first.length, 40)
  assert.deepEqual(await walk(3), first)
  assert.notDeepEqual(await walk(4), first)
})

test('stops at an error the page throws, naming the seed and the steps', async () => {
  const page = await open(`<button onclick="null.boom()">break</button>`)
  await assert.rejects(
    monkey(page, { seed: 9, steps: 20 }),
    /seed 9[\s\S]*boom[\s\S]*click button "break"/,
  )
  await page.close()
})

test('a console error fails the walk unless it is allowed', async () => {
  const body = `<button onclick="console.error('quota spent')">go</button>`
  const page = await open(body)
  await assert.rejects(monkey(page, { steps: 20 }), /quota spent/)
  await page.close()
  const again = await open(body)
  await monkey(again, { steps: 5, allow: /quota/ })
  await again.close()
})

test('soak passes a page that lets go and fails one that keeps what it makes', async () => {
  const steady = await open(
    `<button onclick="document.body.dataset.n = String(Date.now())">tick</button>`,
  )
  await soak(steady, { rounds: 4, steps: 10 })
  await steady.close()
  const leaking =
    await open(`<button onclick="(window.kept ||= []).push(...Array.from({length: 400}, () => {
    const d = document.createElement('div'); d.addEventListener('click', () => {}); return d }))">leak</button>`)
  await assert.rejects(soak(leaking, { rounds: 4, steps: 10 }), /grew[\s\S]*(nodes|listeners)/)
  await leaking.close()
})

test('going back never leaves the app, which would reload it and hide a leak', async () => {
  const page = await open('<p>nothing to click</p>')
  await page.evaluate(() => ((window as { kept?: boolean }).kept = true))
  await monkey(page, { steps: 30 })
  assert.equal(await page.evaluate(() => 'kept' in window), true)
  await page.close()
})

test('walks a page that has no address, and strays back to where it began, not the site’s root', async () => {
  const blank = await browser.newPage()
  await blank.setContent('<button>x</button>')
  assert.equal((await monkey(blank, { steps: 5 })).length, 5)
  await blank.close()

  const page = await browser.newPage()
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: route.request().url().startsWith('http://app.test/')
        ? '<button onclick="location.href = \'http://other.test/\'">away</button>'
        : '<p>elsewhere</p>',
    }),
  )
  await page.goto('http://app.test/game/')
  await monkey(page, { steps: 10 })
  assert.equal(page.url(), 'http://app.test/game/')
  await page.close()
})
