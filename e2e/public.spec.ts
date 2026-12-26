import { expect, test } from '@playwright/test'

// What anyone can open without signing in. Runs in every variant of this project, with or without a database.
const PAGES = [
  '/',
  // strip:pricing
  '/pricing',
  // /strip:pricing
  // strip:terms
  '/terms',
  // /strip:terms
  '/privacy',
  '/contact',
  // strip:docs
  '/docs',
  // /strip:docs
  // strip:changelog
  '/changelog',
  // /strip:changelog
  // strip:roadmap
  '/roadmap',
  // /strip:roadmap
]

for (const path of PAGES) {
  test(`${path} renders without errors`, async ({ page }) => {
    const errors: string[] = []
    // the README's promise: out of the box no page asks another company's server for anything
    const outside: string[] = []
    page.on('request', (r) => {
      const { protocol, hostname } = new URL(r.url())
      if (protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(hostname))
        outside.push(r.url())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    expect((await page.goto(path))?.status()).toBe(200)
    await page.waitForLoadState('networkidle')
    // a text that was removed, or never written, shows as its key
    await expect(page.locator('body')).not.toContainText(
      /\b(nav|footer|landing|pricing|common|contact|error|changelog|roadmap)\.[a-z][A-Za-z]*\b/,
    )
    expect(errors).toEqual([])
    expect(outside).toEqual([])
    // what a shared link shows
    for (const property of ['og:title', 'og:description'])
      // oxlint-disable-next-line no-await-in-loop
      await expect(page.locator(`meta[property="${property}"]`)).toHaveAttribute('content', /\S/)
  })
}

test('an unknown address says so, with a way back that works in every variant', async ({
  page,
}) => {
  expect((await page.goto('/no-such-page'))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page
    .getByRole('button', { name: 'Back home' })
    .or(page.getByRole('link', { name: 'Back home' }))
    .click()
  await expect(page).toHaveURL(/:\d+\/$/)
})

test('the contact page gives an address, also with the setting left empty', async ({ page }) => {
  await page.goto('/contact')
  await expect(page.locator('a[href^="mailto:"]')).toHaveAttribute('href', /^mailto:.+@.+/)
})
