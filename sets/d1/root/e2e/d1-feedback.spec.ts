import { expect, test } from '@playwright/test'

import kit from '../kit.config'
import { PASSWORD } from '../scripts/seed/fixtures'

// its own session: the limit is per person, and admins are not held to it
test.use({ storageState: { cookies: [], origins: [] } })

test('a person sends at most 20 reports a day', async ({ page }) => {
  const signUp = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: new URL(kit.serve.e2e.url).origin },
    data: { email: `limit-${Date.now()}@example.com`, password: PASSWORD, name: 'Lea Limit' },
  })
  expect(signUp.ok()).toBe(true)
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  // sent by the page, which adds the CSRF token; one after another, since the count is what is tested
  const statuses = await page.evaluate(async () => {
    const send = async (left: number): Promise<number[]> => {
      if (!left) return []
      const status = await $fetch('/api/feedback', {
        method: 'POST',
        body: { message: `n${left}` },
      }).then(
        () => 200,
        (error: { status: number }) => error.status,
      )
      return [status, ...(await send(left - 1))]
    }
    return send(21)
  })
  expect(statuses).toEqual([...Array(20).fill(200), 429])
})
