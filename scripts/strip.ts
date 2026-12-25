// Takes everything that needs a database out of a copy of the app, leaving a plain site: files, packages, scripts,
// settings and texts. Lines that exist only for the data features sit between `strip:data` and `/strip:data` comments;
// everything else is listed here. `pnpm check:no-data` proves what is left is a working project.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Layers that cannot exist without a database. */
export const DATA_LAYERS = [
  'supabase',
  'account',
  'admin',
  'billing',
  'notes',
  'feedback',
  'tour', // walks through the signed-in navigation
  'email', // nothing left that sends it
]

/** Files and folders of the root app, and around it, that go with them. */
export const DATA_FILES = [
  ...DATA_LAYERS.map((name) => `layers/${name}`),
  'app/layouts/default.vue',
  'app/middleware/auth.global.ts',
  'app/pages/auth',
  'app/pages/login.vue',
  'app/pages/register.vue',
  'app/pages/dashboard.vue',
  'app/components/AuthShell.vue',
  'app/components/NotificationBell.vue',
  'app/components/PasswordInput.vue',
  'app/composables/useUiPrefs.ts',
  'app/plugins/idleLogout.client.ts',
  'app/plugins/uiPrefs.client.ts',
  'app/utils/password.ts',
  'shared/types/database.types.ts',
  'supabase',
  'playwright.prod.config.ts',
  // the specs that sign in, and their helpers; public.spec.ts and a11y.spec.ts stay
  ...[
    'account.spec',
    'api-keys.spec',
    'auth',
    'feedback.spec',
    'global.setup',
    'layout.spec',
    'layout',
    'mfa.spec',
    'monkey.spec',
    'notes.spec',
    'prefs.spec',
    'prod-smoke.spec',
    'register.spec',
    'screenshots.spec',
    'sessions.spec',
    'smoke.spec',
    'tenant-isolation.spec',
    'tenant',
    'totp.test',
    'totp',
  ].map((name) => `e2e/${name}.ts`),
  '.github/workflows/a11y.yml',
  'scripts/seed',
  'scripts/gen-auth-templates.ts',
  'scripts/env-shadow.ts',
  'scripts/env-shadow.test.ts',
  'scripts/vercel-keys.mjs',
  // this removal itself, and its proof
  'scripts/strip.ts',
  'scripts/strip.test.ts',
  'scripts/check-no-data.ts',
]

export const DATA_PACKAGES = [
  '@faker-js/faker',
  '@nuxtjs/supabase',
  '@pinia/nuxt',
  '@supabase/supabase-js',
  '@vue-email/components',
  '@vue-email/render',
  'date-fns',
  'dotenv',
  'driver.js',
  'pinia',
  'supabase',
]

export const DATA_SCRIPTS = [
  'check:no-data',
  'db:reset',
  'db:types',
  'deploy:prod',
  'gen:auth-templates',
  'monkey',
  'screenshots',
  'seed',
  'smoke:prod',
  'supabase',
  'vercel:keys',
]

/** Groups of texts (the part of a key before its first dot) that only signed-in pages use. */
export const DATA_TEXTS = [
  'account',
  'admin',
  'apiKeys',
  'auth',
  'billing',
  'dashboard',
  'feedback',
  'forgotPassword',
  'login',
  'mfa',
  'notes',
  'notifications',
  'prefs',
  'register',
  'sessions',
  'setPassword',
]

/** Texts that stay, but describe the starter with its database. */
export const PLAIN_TEXTS: Record<string, Record<string, string>> = {
  en: {
    'footer.tagline': 'A batteries-included Nuxt starter for shipping fast.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.seoDescription':
      'A Nuxt starter with i18n, dark mode and observability, ready to grow.',
  },
  sr: {
    'footer.tagline': 'Nuxt starter sa svime što je potrebno za brzo lansiranje.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.seoDescription':
      'Nuxt starter sa dva jezika, tamnom temom i praćenjem, spreman da raste.',
  },
}

/** Files that stay, with lines of their own to drop. */
export const MARKED_FILES = [
  '.env.example',
  'e2e/a11y.spec.ts',
  'forge.toml',
  'kit.config.ts',
  'nuxt.config.ts',
  'playwright.config.ts',
  'scripts/doctor.ts',
  'scripts/integrations.ts',
  'scripts/rename.mjs',
  'vitest.config.ts',
  'app/app.vue',
  'app/layouts/marketing.vue',
  'layers/marketing/app/pages/index.vue',
  'layers/marketing/app/pages/pricing.vue',
]

export function stripBlocks(source: string, tag: string): string {
  const open = new RegExp(`(//|<!--|#)\\s*strip:${tag}\\b`)
  const close = new RegExp(`(//|<!--|#)\\s*/strip:${tag}\\b`)
  let inside = false
  const kept = source.split('\n').filter((line) => {
    if (close.test(line)) {
      inside = false
      return false
    }
    if (open.test(line)) inside = true
    return !inside
  })
  if (inside) throw new Error(`a strip:${tag} block is never closed`)
  return kept.join('\n')
}

/** Removes `'./layers/<name>',` lines from a config's extends, and the comment lines right above each. */
export function dropLayers(config: string, names: string[]): string {
  const lines: string[] = []
  for (const line of config.split('\n')) {
    if (names.some((name) => line.trim() === `'./layers/${name}',`)) {
      while (lines.at(-1)?.trim().startsWith('//')) lines.pop()
    } else lines.push(line)
  }
  return lines.join('\n')
}

export function dropPackageEntries(json: string, packages: string[], scripts: string[]): string {
  const pkg = JSON.parse(json)
  for (const name of packages) {
    delete pkg.dependencies?.[name]
    delete pkg.devDependencies?.[name]
  }
  for (const name of scripts) delete pkg.scripts?.[name]
  return `${JSON.stringify(pkg, null, 2)}\n`
}

export function dropTexts(json: string, groups: string[], words: Record<string, string>): string {
  const texts: Record<string, string> = JSON.parse(json)
  for (const key of Object.keys(texts)) if (groups.includes(key.split('.')[0]!)) delete texts[key]
  for (const [key, text] of Object.entries(words)) {
    if (!(key in texts)) throw new Error(`no text ${key} to reword`)
    texts[key] = text
  }
  return `${JSON.stringify(texts, null, 2)}\n`
}

export function stripData(dir: string) {
  const edit = (file: string, change: (text: string) => string) =>
    writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8')))
  for (const path of DATA_FILES) rmSync(join(dir, path), { recursive: true, force: true })
  for (const file of MARKED_FILES) edit(file, (text) => stripBlocks(text, 'data'))
  edit('nuxt.config.ts', (text) => dropLayers(text, DATA_LAYERS))
  edit('package.json', (text) => dropPackageEntries(text, DATA_PACKAGES, DATA_SCRIPTS))
  for (const [locale, words] of Object.entries(PLAIN_TEXTS))
    edit(`i18n/locales/${locale}.json`, (text) => dropTexts(text, DATA_TEXTS, words))
}
