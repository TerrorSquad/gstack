import { expect, test } from '@playwright/test'
import { globSync } from 'node:fs'

// Every route the server has, asked by someone who is not signed in. The list is read from the files, so a new route
// is covered the day it is added: it either refuses, or is named below with why it answers anyone.
const PUBLIC: Record<string, string> = {
  'get health': 'says only whether the app is up',
  'post sentry': 'error reports from visitors, rate limited',
  'get dev/email-list': 'mail previews, in development only',
  'get dev/email-preview': 'mail previews, in development only',
  'post hooks/billing': 'signed by the payment provider, and skipped when billing is off',
}

const routes = globSync(['server/api/**/*.ts', 'layers/*/server/api/**/*.ts'])
  .filter((file) => !file.endsWith('.test.ts'))
  .map((file) => {
    const route = file.replace(/^.*?server\/api\//, '').replace(/\.ts$/, '')
    const method = /\.(get|post|put|patch|delete)$/.exec(route)?.[1]
    const path = route.replace(/\.(get|post|put|patch|delete)$/, '').replace(/\/index$/, '')
    return { method: method ?? 'get', path }
  })
  // the sign-in library's own routes: it decides who may call what
  .filter(({ path }) => !path.startsWith('auth/'))

test.use({ storageState: { cookies: [], origins: [] } })

test('every route refuses someone who is not signed in', async ({ page }) => {
  await page.goto('/')
  // without it a write is refused for the missing token, which would hide a route that checks nothing
  const token = await page.locator('meta[name="csrf-token"]').getAttribute('content')
  expect(token).toBeTruthy()

  expect(routes.length).toBeGreaterThan(0)
  for (const { method, path } of routes) {
    const name = `${method} ${path}`
    if (name in PUBLIC) continue
    const url = `/api/${path.replaceAll(/\[[^\]]+\]/g, '00000000-0000-0000-0000-000000000000')}`
    // oxlint-disable-next-line no-await-in-loop
    const response = await page.request.fetch(url, {
      method: method.toUpperCase(),
      headers: { 'csrf-token': token! },
      // something to read, for the routes that look at the body before they look at who is asking
      data: method === 'get' ? undefined : { code: 'x' },
    })
    // oxlint-disable-next-line no-await-in-loop
    const body = await response.text()
    expect.soft(body, name).not.toMatch(/csrf/i)
    // `me` answers, with nobody
    if (path === 'me') expect.soft(body, name).toBe('')
    else
      expect.soft([401, 403], `${name} answered ${response.status()}`).toContain(response.status())
  }
})
