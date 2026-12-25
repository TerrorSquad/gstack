import { expect, test } from '@playwright/test'
import { monkey } from 'gstack-kit/monkey'

import { PASSWORD } from '../scripts/seed/fixtures'
import { login, SIGNED_OUT } from './auth'
import { newTenantAdmin } from './tenant'

test.use({ storageState: SIGNED_OUT })

// Random clicking and typing through the signed-in app, in a tenant of its own: `pnpm monkey`. A failure names its
// seed; MONKEY_SEED=<n> walks the same way again.
const seeds = process.env.MONKEY_SEED ? [Number(process.env.MONKEY_SEED)] : [1, 2, 3]

for (const seed of seeds) {
  test(`monkey walk, seed ${seed}`, async ({ page }) => {
    test.setTimeout(300_000)
    const email = await newTenantAdmin(PASSWORD)
    await login(page, email)
    const steps = await monkey(page, {
      seed,
      steps: Number(process.env.MONKEY_STEPS ?? 150),
      // what would end the session or the account
      skip: '[aria-label="Log out"], [aria-label="Odjava"], [data-testid=sessions-section] button, button[class*=error]',
      // refused input is the app doing its job
      allow: /Failed to load resource: the server responded with a status of 4\d\d/,
    })
    expect(steps.length).toBeGreaterThan(0)
  })
}
