import { expect, test } from '@playwright/test'

import {
  ACME_SECRET_NOTE_TITLE,
  // strip:admin
  ADMIN,
  MEMBER,
  // /strip:admin
  ADMIN2,
} from '../scripts/seed/fixtures'
import { login } from './auth'

// The headline security guarantee: RLS scopes every row to the caller's tenant.
// Here a Globex user logs in and must never see Acme's seeded "secret" note —
// not in the list, not in search, not by guessing its route. This runs its own
// login (Globex), so it deliberately does NOT use the saved admin session.
test.describe('tenant isolation (RLS)', () => {
  test('a Globex admin cannot see Acme notes', async ({ page }) => {
    await login(page, ADMIN2.email)

    // The seeded Acme secret title must be absent from Globex's notes list.
    await page.goto('/notes')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(ACME_SECRET_NOTE_TITLE)).toHaveCount(0)

    // Searching for it returns nothing (client filters over RLS-scoped rows).
    const search = page.getByPlaceholder(/Search notes|Pretraži beleške/)
    if (await search.count()) {
      await search.fill(ACME_SECRET_NOTE_TITLE)
      await expect(page.getByText(ACME_SECRET_NOTE_TITLE)).toHaveCount(0)
    }
  })

  test('the notes API returns no Acme rows for a Globex caller', async ({ page }) => {
    await login(page, ADMIN2.email)

    // Hit the data path the app uses and assert the secret title is nowhere in
    // the payload — proves isolation at the source, not just the rendered list.
    const body = await page.evaluate(async () => {
      const res = await fetch('/notes', { headers: { accept: 'text/html' } })
      return res.text()
    })
    expect(body).not.toContain(ACME_SECRET_NOTE_TITLE)
  })

  // strip:admin
  // the admin routes use the service role, which RLS does not hold back: each one checks the tenant itself
  test('a Globex admin cannot act on an Acme member', async ({ page }) => {
    const users = async () =>
      (await (await page.request.get('/api/admin/users')).json()) as { id: string; email: string }[]
    // whose id to try: Acme's admin reads it from their own list
    await login(page, ADMIN.email)
    const member = (await users()).find((u) => u.email === MEMBER.email)!
    await page.context().clearCookies()

    await login(page, ADMIN2.email)
    expect((await users()).map((u) => u.email)).not.toContain(MEMBER.email)

    await page.goto('/admin')
    const token = await page.locator('meta[name="csrf-token"]').getAttribute('content')
    for (const [route, data] of [
      ['ban', { banned: false }],
      ['set-role', { role: 'member' }],
      ['impersonate', {}],
      ['delete-user', {}],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop
      const response = await page.request.post(`/api/admin/${route}`, {
        headers: { 'csrf-token': token! },
        data: { userId: member.id, ...data },
      })
      expect.soft(response.status(), route).toBe(404)
    }
  })
  // /strip:admin
})
