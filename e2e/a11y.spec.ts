import { expect, type Page, test } from '@playwright/test'
import { checkA11y, injectAxe } from 'axe-playwright'

// Scans the public pages, and as the seeded admin (storageState set at the project level) the signed-in ones,
// for WCAG violations.
const PAGES = [
  '/',
  // strip:pricing
  '/pricing',
  // /strip:pricing
  // strip:terms
  '/terms',
  // /strip:terms
  '/privacy',
  '/contact',
  // strip:docs
  '/docs',
  // /strip:docs
  // strip:changelog
  '/changelog',
  // /strip:changelog
  // strip:roadmap
  '/roadmap',
  // /strip:roadmap
  // strip:data
  '/dashboard',
  '/notes',
  '/notes/new',
  '/account',
  // /strip:data
  // strip:billing
  '/billing',
  // /strip:billing
  // strip:admin
  '/admin',
  // /strip:admin
]

/**
 * Fields a person can see that have no label. Stricter than axe on purpose, which accepts a placeholder as a name: a
 * placeholder is gone once something is typed. Also every label that points at nothing, as after a hydration mismatch.
 */
const unnamed = (page: Page) =>
  page.evaluate(() => {
    const seen = (el: Element) => el.getBoundingClientRect().height > 1
    const fields = [...document.querySelectorAll('input:not([type=hidden]), textarea, select')]
      .filter((el) => seen(el) && !(el as HTMLInputElement).labels?.length)
      .filter(
        (el) =>
          !el.getAttribute('aria-label')?.trim() &&
          !document.getElementById(el.getAttribute('aria-labelledby')?.split(' ')[0] ?? ''),
      )
    const labels = [...document.querySelectorAll('label[for]')].filter(
      (el) => !document.getElementById((el as HTMLLabelElement).htmlFor),
    )
    return [...fields, ...labels].map((el) => el.outerHTML.slice(0, 160))
  })

// Disabled because they fire only on Nuxt UI's dashboard chrome (which we don't
// own), not on app content:
//   region / landmark-unique — UDashboardNavbar's <h1> and the brand link sit
//     outside a landmark, and UNavigationMenu (inheritAttrs:false) renders an
//     unlabelled <nav>, so multiple instances can't be named apart.
// Everything the app controls (contrast, names, titles, lang, headings) stays on.
const DISABLED_RULES = ['region', 'landmark-unique']

// Nuxt DevTools floats its own panels over every page in dev; they are not the app, so axe skips them.
const DEVTOOLS = 'nuxt-devtools-frame, devframes-onboard'

// Passed as checkA11y's `axeOptions` option (the axe-core run config).
const axeRunOptions = {
  rules: Object.fromEntries(DISABLED_RULES.map((id) => [id, { enabled: false }])),
}

// Both themes: dark mode has its own contrast tokens (see main.css .dark).
for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme })
    for (const path of PAGES) {
      test(`a11y: ${path}`, async ({ page }) => {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        expect(await unnamed(page)).toEqual([])
        await injectAxe(page)
        await checkA11y(
          page,
          { exclude: [DEVTOOLS] },
          {
            detailedReport: true,
            detailedReportOptions: { html: true },
            axeOptions: axeRunOptions,
          },
        )
      })
    }
  })
}

// strip:data
/**
 * Auth pages, scanned signed-OUT. They're absent from PAGES above because the
 * project's saved admin session redirects them away — which meant the most
 * form-dense, highest-stakes screens in the app had no a11y coverage at all.
 */
const LOGGED_OUT_PAGES = ['/login', '/register', '/auth/forgot-password']

for (const theme of ['light', 'dark'] as const) {
  for (const path of LOGGED_OUT_PAGES) {
    test(`a11y: ${path} (${theme}, logged out)`, async ({ browser }) => {
      const ctx = await browser.newContext({
        storageState: { cookies: [], origins: [] },
        colorScheme: theme,
      })
      const page = await ctx.newPage()
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await unnamed(page)).toEqual([])
      await injectAxe(page)
      await checkA11y(
        page,
        { exclude: [DEVTOOLS] },
        {
          detailedReport: true,
          detailedReportOptions: { html: true },
          axeOptions: axeRunOptions,
        },
      )
      await ctx.close()
    })
  }
}
// /strip:data
