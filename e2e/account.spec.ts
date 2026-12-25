import { expect, test, type Page } from '@playwright/test'
// strip:supabase
import { readFile } from 'node:fs/promises'
// /strip:supabase

import { PASSWORD } from '../scripts/seed/fixtures'
import { login, SIGNED_OUT } from './auth'
import { canSignIn, newTenantAdmin, resetToken, userOf } from './tenant'
// strip:supabase
import { adminDb, joinTeam, profileOf } from './tenant'
// /strip:supabase

test.use({ storageState: SIGNED_OUT })

const NEW_PASSWORD = 'Changed123!Changed'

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
  // signed in again, or asked to
  await expect(page).toHaveURL(/\/(dashboard|login)/)
}

/** Some backends ask for the current password too. The password form's field comes first on the page. */
const fillCurrent = async (page: Page, password: string) => {
  const field = page.getByLabel(/^(Current password|Trenutna lozinka)/).first()
  if (await field.isVisible()) await field.fill(password)
}

test('account page: name, avatar, email and password', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  await login(page, email)
  await open(page, '/account')

  await page.getByLabel(/Full name|Ime i prezime/).fill('Renamed Admin')
  await page.getByRole('button', { name: /^(Save|Sačuvaj)$/ }).click()
  await expect(page.getByText(/^(Saved\.|Sačuvano\.)$/).first()).toBeVisible()
  expect((await userOf(email)).name).toBe('Renamed Admin')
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
  const { avatarUrl } = await userOf(email)
  expect(avatarUrl).toBeTruthy()
  await expect(page.locator(`img[src="${avatarUrl}"]`).first()).toBeVisible()

  await page.getByLabel(/New email|Novi email/).fill(`moved-${email}`)
  await page.getByRole('button', { name: /Update email|Ažuriraj email/ }).click()
  await expect(page.getByText(/Check your new email|Proverite novi email/).first()).toBeVisible()

  // too short for the server, so the form says so itself
  await fillPasswords(page, 'Short123!ab')
  await page.getByRole('button', { name: /Update password|Ažuriraj lozinku/ }).click()
  await expect(page.getByText(/at least 12|najmanje 12/).first()).toBeVisible()

  await fillCurrent(page, PASSWORD)
  await fillPasswords(page, NEW_PASSWORD)
  await page.getByRole('button', { name: /Update password|Ažuriraj lozinku/ }).click()
  await expect(page.getByText(/Password updated|Lozinka je ažurirana/).first()).toBeVisible()
  expect(await canSignIn(email, NEW_PASSWORD)).toBe(true)
})

test('forgotten password: the mailed link sets a new one', async ({ page, request }) => {
  const email = await newTenantAdmin(PASSWORD)
  await open(page, '/auth/forgot-password')
  await page.getByLabel(/Email/i).fill(email)
  await page.getByRole('button', { name: /Send link|Pošalji link/ }).click()
  await expect(page.getByText(/we sent a reset link|poslali smo link/)).toBeVisible()

  let token = ''
  await expect.poll(async () => (token = await resetToken(email, request))).not.toBe('')

  await open(page, `/auth/set-password?token_hash=${token}&type=recovery`)
  await expect(page).toHaveURL(/\/auth\/set-password$/) // the token was accepted
  await setPasswordThere(page)
  expect(await canSignIn(email, NEW_PASSWORD)).toBe(true)
})

// strip:supabase
test('invite-style link: the session in the address is adopted', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const { data, error } = await adminDb().auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  const { access_token, refresh_token } = data.session
  await open(page, `/auth/set-password#access_token=${access_token}&refresh_token=${refresh_token}`)
  await expect(page).toHaveURL(/\/auth\/set-password$/)
  await setPasswordThere(page)
  expect(await canSignIn(email, NEW_PASSWORD)).toBe(true)
})
// /strip:supabase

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

// strip:notifications
test('the bell names who wrote which note', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const db = adminDb()
  const { data: me, error: mine } = await db
    .from('profiles')
    .select('*')
    .eq('email', email)
    .single()
  if (mine) throw mine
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
// /strip:notifications

test('deleting the account ends it', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  await login(page, email)
  await open(page, '/account')
  await page.getByRole('button', { name: /^(Delete account|Obriši nalog)$/ }).click()
  await page.getByRole('button', { name: /^(Confirm|Potvrdi)$/ }).click()
  await expect(page).not.toHaveURL(/\/account/)
  expect(await canSignIn(email, PASSWORD)).toBe(false)
})

// strip:supabase
const deleteAccount = async (page: Page) => {
  await open(page, '/account')
  await page.getByRole('button', { name: /^(Delete account|Obriši nalog)$/ }).click()
  await page.getByRole('button', { name: /^(Confirm|Potvrdi)$/ }).click()
}

test('the export holds all of my notes and none of a colleague’s', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const me = await profileOf(email)
  const colleague = await joinTeam(me.tenant_id, PASSWORD)
  // one more than the data API answers in one go
  const note = (user_id: string, title: string) => ({
    user_id,
    title,
    tenant_id: me.tenant_id,
    body: '',
  })
  const mine = Array.from({ length: 1001 }, (_, i) => note(me.id, `mine ${i}`))
  const { error } = await adminDb()
    .from('notes')
    .insert([...mine, note(colleague, 'theirs')])
  if (error) throw error

  await login(page, email)
  await open(page, '/account')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /^(Download my data|Preuzmi moje podatke)$/ }).click()
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(data.notes).toHaveLength(1001)
  expect(data.notes.map((n: { title: string }) => n.title)).not.toContain('theirs')
})

test('the only admin cannot leave a team without one', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  await joinTeam((await profileOf(email)).tenant_id, PASSWORD)
  await login(page, email)
  await deleteAccount(page)
  await expect(page.getByText(/another admin first|drugog administratora/).first()).toBeVisible()
  expect(await canSignIn(email, PASSWORD)).toBe(true)
})

test('a team of one goes with its account', async ({ page }) => {
  const email = await newTenantAdmin(PASSWORD)
  const { tenant_id } = await profileOf(email)
  await login(page, email)
  await deleteAccount(page)
  await expect(page).not.toHaveURL(/\/account/)
  const { data } = await adminDb().from('tenants').select('id').eq('id', tenant_id)
  expect(data).toEqual([])
})
// /strip:supabase

test('health answers', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toMatchObject({ status: 'ok', db: 'ok' })
})

// strip:notifications
test('the notification hook takes nothing without its secret', async ({ request }) => {
  // without the shared secret the hook takes nothing
  const hook = await request.post('/api/hooks/notification-email', { data: {} })
  expect(hook.status()).toBe(401)
})
// /strip:notifications
