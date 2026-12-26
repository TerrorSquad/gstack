import { expect, test } from '@playwright/test'

// Notes CRUD — the reference feature flow (create → appears → search → delete).
// Runs with the saved admin session against a real local database. Serial so the created note's lifecycle is
// deterministic.
test.describe.serial('notes CRUD', () => {
  const title = `E2E note ${Date.now()}`

  test('creates a note', async ({ page }) => {
    await page.goto('/notes/new')
    await page.waitForLoadState('networkidle')
    await page.getByLabel(/Title|Naslov/).fill(title)
    await page.getByLabel(/Body|Sadržaj/).fill('created by playwright')
    await page.getByRole('button', { name: /^Save$|^Sačuvaj$/ }).click()

    await expect(page).toHaveURL(/\/notes$/)
    await expect(page.getByText(title)).toBeVisible({ timeout: 15_000 })
  })

  test('filters to the note via search, and the address keeps the search', async ({ page }) => {
    await page.goto('/notes')
    await page.waitForLoadState('networkidle')
    const search = page.getByPlaceholder(/Search notes|Pretraži beleške/)
    // typed key by key: the address must not write over what is being typed
    await search.pressSequentially('e2e nöte')
    await expect(page.getByText(title)).toBeVisible()
    await expect(page).toHaveURL(/\?q=e2e/)
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(search).toHaveValue('e2e nöte')
    await search.fill('no such note')
    await expect(page.getByText(title)).toHaveCount(0)
    await page.getByRole('button', { name: /^(Clear search|Obriši pretragu)$/ }).click()
    await expect(page.getByText(title)).toBeVisible()
    await expect(page).toHaveURL(/\/notes$/)
  })

  test('takes a delete back, then deletes for good', async ({ page }) => {
    await page.goto('/notes')
    await page.waitForLoadState('networkidle') // let Vue hydrate before clicking
    const link = page.getByRole('link', {
      name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    })
    await expect(link).toBeVisible({ timeout: 15_000 })
    // the delete button is the sibling of the note link inside the same card row
    const trash = link.locator('xpath=following-sibling::button').first()

    await trash.click()
    await expect(link).toHaveCount(0)
    await page.getByRole('button', { name: /^Undo$|^Opozovi$/ }).click()
    await expect(link).toBeVisible()

    await trash.click()
    const deleted = page.waitForResponse(
      (r) => /\/(rest\/v1|api)\/notes/.test(r.url()) && r.request().method() === 'DELETE',
      { timeout: 15_000 },
    )
    await deleted
    await page.reload()
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(title)).toHaveCount(0)
  })
})

test('what is typed survives a reload and is gone once saved', async ({ page }) => {
  const title = `Draft ${Date.now()}`
  await page.goto('/notes/new')
  await page.waitForLoadState('networkidle')
  await page.getByLabel(/Title|Naslov/).fill(title)
  await page.reload()
  await expect(page.getByLabel(/Title|Naslov/)).toHaveValue(title)

  await page.getByRole('button', { name: /^Save$|^Sačuvaj$/ }).click()
  await expect(page).toHaveURL(/\/notes$/)
  await page.goto('/notes/new')
  await page.waitForLoadState('networkidle')
  await expect(page.getByLabel(/Title|Naslov/)).toHaveValue('')
})

test('a browser that refuses to keep a draft does not break typing', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => errors.push(`${m.type()}: ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`))
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await page.goto('/notes/new')
  await page.waitForLoadState('networkidle')
  await page.getByLabel(/Title|Naslov/).fill('not kept')
  await expect(page.getByLabel(/Title|Naslov/)).toHaveValue('not kept')
  await page.waitForTimeout(500)
  expect(errors.join()).not.toContain('QuotaExceededError')
})

test('a list that fails to load says so and can be tried again', async ({ page }) => {
  // a page that has not loaded the notes: the others share the list they already have
  await page.goto('/contact')
  await page.waitForLoadState('networkidle')
  const data = /\/(rest\/v1|api)\/notes/
  await page.route(data, (route) => route.abort())
  // moved in the app, so the browser does the loading
  await page.evaluate(() => {
    // Vue keeps the app on its root element
    const root = document.querySelector('#__nuxt') as unknown as Record<
      string,
      { config: { globalProperties: { $router: { push: (to: string) => unknown } } } }
    >
    void root['__vue_app__']!.config.globalProperties.$router.push('/notes')
  })
  await expect(page.getByText(/Loading failed|Učitavanje nije uspelo/)).toBeVisible({
    timeout: 15_000,
  })
  await page.unroute(data)
  await page.getByRole('button', { name: /^Try again$|^Pokušaj ponovo$/ }).click()
  await expect(page.getByText(/Loading failed|Učitavanje nije uspelo/)).toHaveCount(0)
})

test('the keyboard reaches any page', async ({ page }) => {
  await page.goto('/account')
  await page.waitForLoadState('networkidle')
  // the top bar names the page, also for the entries at the foot of the sidebar
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Account$|^Nalog$/)
  // the test browser says it is Windows, so it is Ctrl here on any machine
  await page.keyboard.press('Control+k')
  const palette = page.getByRole('dialog')
  await palette.getByRole('textbox').fill('New note')
  // the key that does the same is shown beside it
  await expect(palette.getByRole('option').first()).toHaveText(/^New note/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/notes\/new$/)
})

test('? lists the shortcuts, and they work outside a text field', async ({ page }) => {
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  await page.keyboard.press('?')
  const list = page.getByRole('dialog', { name: /^(Keyboard shortcuts|Prečice na tastaturi)$/ })
  await expect(list.getByText(/^(New note|Nova beleška)$/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)

  await page.keyboard.press('n')
  await expect(page).toHaveURL(/\/notes\/new$/)
  await page.getByLabel(/Title|Naslov/).pressSequentially('gd?')
  await expect(page).toHaveURL(/\/notes\/new$/)
  await expect(list).toHaveCount(0)
  await page.getByLabel(/Title|Naslov/).fill('')
  await page.getByLabel(/Title|Naslov/).blur()
  await page.keyboard.press('g')
  await page.keyboard.press('d')
  await expect(page).toHaveURL(/\/dashboard$/)
  // two keys in a row are one shortcut, not the second key's own
  await page.keyboard.press('g')
  await page.keyboard.press('n')
  await expect(page).toHaveURL(/\/notes$/)

  await page.keyboard.press('?')
  await list.getByRole('switch').click()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await page.keyboard.press('n')
  await expect(page).toHaveURL(/\/notes$/)
})

test('a button that is working cannot be clicked twice', async ({ page }) => {
  await page.goto('/dashboard')
  await page.waitForLoadState('networkidle')
  // never answered, so the sign-out stays under way and the session stays alive
  await page.route(/\/(auth\/v1\/logout|api\/auth\/sign-out)/, () => {})
  const logout = page.getByRole('button', { name: /^Log ?out$|^Sign out$|^Odjav/ })
  await logout.click()
  await expect(logout).toBeDisabled()
})
