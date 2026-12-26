import { expect, test } from '@playwright/test'

import kit from '../kit.config'
import { PASSWORD } from '../scripts/seed/fixtures'

// its own session: the limit is per person, and admins are not held to it
test.use({ storageState: { cookies: [], origins: [] } })

test('a person sends at most 20 reports a day', async ({ request }) => {
  const headers = { origin: new URL(kit.serve.e2e.url).origin }
  const signUp = await request.post('/api/auth/sign-up/email', {
    headers,
    data: { email: `limit-${Date.now()}@example.com`, password: PASSWORD, name: 'Lea Limit' },
  })
  expect(signUp.ok()).toBe(true)
  const statuses: number[] = []
  for (let i = 0; i < 21; i++) {
    // one after another: the count is what is being tested
    // oxlint-disable-next-line no-await-in-loop
    const sent = await request.post('/api/feedback', { headers, data: { message: `n${i}` } })
    statuses.push(sent.status())
  }
  expect(statuses.slice(0, 20)).toEqual(Array(20).fill(200))
  expect(statuses.at(-1)).toBe(429)
})
