import { expect, test } from '@playwright/test'

// The help pages are Markdown in layers/docs/content, read by anyone.
test('help pages open, link to each other and speak the reader’s language', async ({ page }) => {
  expect((await page.goto('/docs'))?.status()).toBe(200)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible()

  const list = page.getByRole('navigation', { name: 'Help pages' })
  await list.getByRole('link', { name: 'Your first steps' }).click()
  await expect(page).toHaveURL(/\/docs\/first-steps$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Your first steps' })).toBeVisible()

  await page.getByRole('button', { name: 'Srpski' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Prvi koraci' })).toBeVisible()
})

test('a help page that does not exist is a 404', async ({ page }) => {
  expect((await page.goto('/docs/no-such-page'))?.status()).toBe(404)
})
