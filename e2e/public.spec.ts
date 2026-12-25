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
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    expect((await page.goto(path))?.status()).toBe(200)
    await page.waitForLoadState('networkidle')
    // a text that was removed, or never written, shows as its key
    await expect(page.locator('body')).not.toContainText(
      /\b(nav|footer|landing|pricing|common|error|changelog|roadmap)\.[a-z][A-Za-z]*\b/,
    )
    expect(errors).toEqual([])
  })
}
