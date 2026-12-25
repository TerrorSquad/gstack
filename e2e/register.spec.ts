import { expect, test } from '@playwright/test'

import { PASSWORD } from '../scripts/seed/fixtures'
import { SIGNED_OUT } from './auth'
import { userOf } from './tenant'

test.use({ storageState: SIGNED_OUT })

test('a visitor signs up', async ({ page }) => {
  const email = `e2e-new-${Date.now()}@example.com`
  await page.goto('/register')
  await page.waitForLoadState('networkidle')
  await page.getByLabel(/Full name|Ime i prezime/).fill('New Person')
  await page.getByLabel(/^Email/i).fill(email)
  await page
    .getByLabel(/^(Password|Lozinka)/)
    .first()
    .fill(PASSWORD)
  await page
    .getByLabel(/^(Confirm password|Potvrdite lozinku)/)
    .first()
    .fill(PASSWORD)
  await page.getByRole('button', { name: /^(Next|Dalje|Register|Registruj se)$/ }).click()
  // the organisation, where there are organisations
  const company = page.getByLabel(/^(Organisation name|Naziv organizacije)/)
  if (await company.isVisible()) {
    await company.fill(`E2E ${email}`)
    await page.getByRole('button', { name: /^(Register|Registruj se)$/ }).click()
  }
  // signed in at once, or asked to confirm from the mail: each backend's own choice
  await expect(
    page
      .getByRole('heading', { name: /New Person/ })
      .or(page.getByText(/^(Check your email|Proverite)/)),
  ).toBeVisible()
  expect((await userOf(email)).name).toBe('New Person')
})

test('a social login that was refused says so', async ({ page }) => {
  await page.goto('/login?error=unable_to_create_session')
  await expect(page.getByText(/Sign-in failed|Prijava nije uspela/)).toBeVisible()
})
