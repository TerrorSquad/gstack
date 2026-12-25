import { expect, test } from '@playwright/test'

import { PASSWORD } from '../scripts/seed/fixtures'
import { login, SIGNED_OUT } from './auth'
import { newTenantAdmin } from './tenant'

test.use({ storageState: SIGNED_OUT })

test('nothing of anyone is read without signing in', async ({ request }) => {
  const paths = [
    '/api/notes',
    // strip:feedback
    '/api/feedback',
    // /strip:feedback
    '/api/sessions',
    '/api/two-factor/codes',
  ]
  const answers = await Promise.all(paths.map((path) => request.get(path)))
  expect(answers.map((a) => a.status())).toEqual(paths.map(() => 401))
  expect(await (await request.get('/api/me')).text()).toBe('')
})

test('one person cannot reach the notes of another', async ({ page, browser }) => {
  const owner = await newTenantAdmin(PASSWORD)
  await login(page, owner)
  await page.goto('/notes/new')
  await page.waitForLoadState('networkidle')
  await page.getByLabel(/Title|Naslov/).fill('Only mine')
  await page.getByRole('button', { name: /^Save$|^Sačuvaj$/ }).click()
  await expect(page).toHaveURL(/\/notes$/)
  const mine = (await (await page.request.get('/api/notes')).json()) as { id: string }[]
  expect(mine).toHaveLength(1)

  const other = await browser.newPage({ storageState: SIGNED_OUT })
  await login(other, await newTenantAdmin(PASSWORD))
  expect(await (await other.request.get('/api/notes')).json()).toEqual([])
  expect((await other.request.get(`/api/notes/${mine[0]!.id}`)).status()).toBe(404)
  await other.close()
})
