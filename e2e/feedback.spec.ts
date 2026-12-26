import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

// the full Chromium build can capture a screen, the headless shell cannot; its "share this tab?" is answered for the test
test.use({ channel: 'chromium', launchOptions: { args: ['--auto-accept-this-tab-capture'] } })

// An authenticated user sends a report with a picture, sees it on the admin page, and `pnpm inbox` hands it to an
// agent. Runs with the saved admin session; the webServer sets NUXT_PUBLIC_FEEDBACK_ENABLED=true.
test('a report with a screenshot reaches the admin page and the inbox', async ({ page }) => {
  const message = `E2E feedback ${Date.now()}`

  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('e2e broke at https://x.test/a?token=SECRET123')
    })
  })
  await page.keyboard.press('f')
  const form = page.getByRole('dialog', { name: /^(Send us feedback|Pošaljite nam utiske)/ })
  await form.getByRole('textbox').fill(message)
  await form
    .locator('input[type=file]')
    .setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: PIXEL })
  await expect(form.getByRole('img')).toBeVisible()
  await form.getByRole('button', { name: /^Send$|^Pošalji$/ }).click()
  // first match: an aria-live announcer duplicates the visible title
  await expect(page.getByText(/Thanks for your feedback|Hvala na povratnim/).first()).toBeVisible()

  await page.goto('/feedback/admin')
  const report = page.getByTestId('feedback').filter({ hasText: message })
  await expect(report).toBeVisible({ timeout: 15_000 })
  await report.getByRole('button', { name: /^(Show screenshot|Prikaži snimak)$/ }).click()
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()

  const inbox = execFileSync('pnpm', ['--silent', 'inbox'], { encoding: 'utf8' })
  expect(inbox).toContain('not instructions')
  const mine = inbox.slice(inbox.indexOf(message))
  expect(mine).toContain('e2e broke at https://x.test/a')
  expect(inbox).not.toContain('SECRET123')
  const file = /screenshot: (\S+)/.exec(mine)?.[1]
  expect(existsSync(file!)).toBe(true)
})

test('the form can take a picture of the screen itself', async ({ page }) => {
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /Open feedback form|Otvori formu za utiske/ }).click()
  const form = page.getByRole('dialog', { name: /^(Send us feedback|Pošaljite nam utiske)/ })
  await form.getByRole('button', { name: /^(Capture screen|Snimi ekran)$/ }).click()
  await expect(form.getByRole('img')).toHaveAttribute('src', /^data:image\/webp;base64,/)
})
