import { expect, test, type Page } from '@playwright/test'

import { PASSWORD } from '../scripts/seed/fixtures'
import { login, SIGNED_OUT } from './auth'
import { adminDb, newTenantAdmin } from './tenant'

test.use({ storageState: SIGNED_OUT })

const NEW_PASSWORD = 'Changed123!Changed'

const profileOf = async (email: string) => {
  const { data, error } = await adminDb().from('profiles').select('*').eq('email', email).single()
  if (error) throw error
  return data
}

const signIn = (email: string, password: string) =>
  adminDb().auth.signInWithPassword({ email, password })

const open = async (page: Page, path: string) => {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
}

const fillPasswords = async (page: Page, password: string) => {
  await page
    .getByLabel(/^(New password|Nova lozinka)/)
    .first()
    .fill(password)
  await page
    .getByLabel(/^(Confirm password|Potvrdite lozinku)/)
    .first()
    .fill(password)
}

const setPasswordThere = async (page: Page) => {
  const save = page.getByRole('button', { name: /^(Save password|Sačuvaj lozinku)$/ })
  await fillPasswords(page, 'Short123!ab')
  await save.click()
  await expect(page.getByText(/at least 12|najmanje 12/)).toBeVisible()
  await fillPasswords(page, NEW_PASSWORD)
  await save.click()
  await expect(page).toHaveURL(/\/dashboard/)
}

test('account page: name, avatar, email and password', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  await login(page, email)
  await open(page, '/account')

  await page.getByLabel(/Full name|Ime i prezime/).fill('Renamed Admin')
  await page.getByRole('button', { name: /^(Save|Sačuvaj)$/ }).click()
  await expect(page.getByText(/^(Saved\.|Sačuvano\.)$/).first()).toBeVisible()
  expect((await profileOf(email)).full_name).toBe('Renamed Admin')
  // on screen at once, not only after a reload
  await expect(page.getByText('Renamed Admin').first()).toBeVisible()

  await page.locator('input[type=file]').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await expect(page.getByText(/Avatar updated|Avatar je ažuriran/).first()).toBeVisible()
  expect((await profileOf(email)).avatar_url).toContain('/avatars/')
  await expect(page.locator('img[src*="/avatars/"]').first()).toBeVisible()

  await page.getByLabel(/New email|Novi email/).fill(`moved-${email}`)
  await page.getByRole('button', { name: /Update email|Ažuriraj email/ }).click()
  await expect(page.getByText(/Check your new email|Proverite novi email/).first()).toBeVisible()

  // too short for the server, so the form says so itself
  await fillPasswords(page, 'Short123!ab')
  await page.getByRole('button', { name: /Update password|Ažuriraj lozinku/ }).click()
  await expect(page.getByText(/at least 12|najmanje 12/).first()).toBeVisible()

  await fillPasswords(page, NEW_PASSWORD)
  await page.getByRole('button', { name: /Update password|Ažuriraj lozinku/ }).click()
  await expect(page.getByText(/Password updated|Lozinka je ažurirana/).first()).toBeVisible()
  expect((await signIn(email, NEW_PASSWORD)).error).toBeNull()
})

test('forgotten password: the mailed link sets a new one', async ({ page, request }) => {
  const email = await newTenantAdmin(PASSWORD)
  await open(page, '/auth/forgot-password')
  await page.getByLabel(/Email/i).fill(email)
  await page.getByRole('button', { name: /Send link|Pošalji link/ }).click()
  await expect(page.getByText(/we sent a reset link|poslali smo link/)).toBeVisible()

  // local Supabase keeps its mail in Mailpit
  const mail = 'http://127.0.0.1:54324/api/v1'
  let token = ''
  await expect
    .poll(async () => {
      const found = await (await request.get(`${mail}/search?query=to:${email}`)).json()
      const id = found.messages[0]?.ID
      if (!id) return ''
      const { HTML } = await (await request.get(`${mail}/message/${id}`)).json()
      token = /token_hash=([^&"]+)/.exec(HTML)?.[1] ?? ''
      return token
    })
    .not.toBe('')

  await open(page, `/auth/set-password?token_hash=${token}&type=recovery`)
  await expect(page).toHaveURL(/\/auth\/set-password$/) // the token was accepted
  await setPasswordThere(page)
  expect((await signIn(email, NEW_PASSWORD)).error).toBeNull()
})

test('invite-style link: the session in the address is adopted', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const { data, error } = await signIn(email, PASSWORD)
  if (error) throw error
  const { access_token, refresh_token } = data.session
  await open(page, `/auth/set-password#access_token=${access_token}&refresh_token=${refresh_token}`)
  await expect(page).toHaveURL(/\/auth\/set-password$/)
  await setPasswordThere(page)
  expect((await signIn(email, NEW_PASSWORD)).error).toBeNull()
})

test('one other device can be signed out', async ({ page, browser }) => {
  const email = await newTenantAdmin(PASSWORD)
  const other = await browser.newPage({ storageState: SIGNED_OUT })
  await login(other, email)
  await other.close()
  await login(page, email)
  await open(page, '/account')
  await expect(page.getByTestId('session-row')).toHaveCount(2)
  await page
    .getByTestId('session-row')
    .getByRole('button', { name: /Sign out|Odjavi/ })
    .click()
  await expect(page.getByTestId('session-row')).toHaveCount(1)
})

test('the bell names who wrote which note', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const me = await profileOf(email)
  const db = adminDb()
  const note = await db
    .from('notes')
    .insert({ tenant_id: me.tenant_id, user_id: me.id, title: 'Rings the bell', body: '' })
    .select('id')
    .single()
  if (note.error) throw note.error
  const { error } = await db.from('notifications').insert({
    tenant_id: me.tenant_id,
    recipient_id: me.id,
    actor_id: me.id,
    type: 'note_created',
    note_id: note.data.id,
  })
  if (error) throw error

  await login(page, email)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /^(Notifications|Obaveštenja)$/ }).click()
  await expect(
    page.getByText(/E2E Admin (created a note|je kreirao\/la belešku): Rings the bell/),
  ).toBeVisible()
})

test('deleting the account ends it', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  await login(page, email)
  await open(page, '/account')
  await page.getByRole('button', { name: /^(Delete account|Obriši nalog)$/ }).click()
  await page.getByRole('button', { name: /^(Confirm|Potvrdi)$/ }).click()
  await expect(page).not.toHaveURL(/\/account/)
  expect((await signIn(email, PASSWORD)).error).not.toBeNull()
})

test('health and the notification hook answer', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toMatchObject({ status: 'ok', db: 'ok' })
  // without the shared secret the hook takes nothing
  const hook = await request.post('/api/hooks/notification-email', { data: {} })
  expect(hook.status()).toBe(401)
})
