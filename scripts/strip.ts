// Makes a variant of the app in a copy of it: `none` takes everything that needs a database out, leaving a plain site;
// `d1` takes Supabase out and puts Better Auth with Cloudflare D1 in (sets/d1). Files, packages, scripts, settings and
// texts go; lines that stay in a file they share sit between `strip:<tag>` and `/strip:<tag>` comments. The tags are
// `supabase` (only with Supabase) and `data` (only with some database). `pnpm check:no-data` and `pnpm check:d1` prove
// what is left is a working project.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type SetName = 'none' | 'd1'

interface Removal {
  layers: string[]
  files: string[]
  packages: string[]
  scripts: string[]
  /** Groups of texts: the part of a key before its first dot. */
  texts: string[]
}

/** What exists only with Supabase. */
const SUPABASE: Removal = {
  layers: ['supabase', 'admin', 'billing', 'email'],
  files: [
    'app/components/NotificationBell.vue',
    'shared/types/database.types.ts',
    'supabase',
    'playwright.prod.config.ts',
    'e2e/api-keys.spec.ts',
    'e2e/prod-smoke.spec.ts',
    'e2e/screenshots.spec.ts',
    'e2e/tenant-isolation.spec.ts',
    '.github/workflows/a11y.yml',
    'scripts/seed/seed.ts',
    'scripts/gen-auth-templates.ts',
    'scripts/env-shadow.ts',
    'scripts/env-shadow.test.ts',
    'scripts/vercel-keys.mjs',
    // the sets themselves, and the proof of them
    'sets',
    'scripts/strip.ts',
    'scripts/strip.test.ts',
    'scripts/check-set.ts',
  ],
  packages: [
    '@faker-js/faker',
    '@nuxtjs/supabase',
    '@supabase/supabase-js',
    '@vue-email/components',
    '@vue-email/render',
    'date-fns',
    'dotenv',
    'supabase',
  ],
  scripts: [
    'check:d1',
    'check:no-data',
    'db:reset',
    'db:types',
    'deploy:prod',
    'gen:auth-templates',
    'screenshots',
    'seed',
    'smoke:prod',
    'supabase',
    'vercel:keys',
  ],
  texts: ['admin', 'apiKeys', 'billing', 'notifications'],
}

/** What goes with any database. */
const DATA: Removal = {
  layers: [
    'account',
    'notes',
    'feedback',
    'tour', // walks through the signed-in navigation
  ],
  files: [
    'app/layouts/default.vue',
    'app/middleware/auth.global.ts',
    'app/pages/auth',
    'app/pages/login.vue',
    'app/pages/register.vue',
    'app/pages/dashboard.vue',
    'app/components/AuthShell.vue',
    'app/components/PasswordInput.vue',
    'app/composables/useUiPrefs.ts',
    'app/plugins/idleLogout.client.ts',
    'app/plugins/uiPrefs.client.ts',
    'app/utils/password.ts',
    'scripts/seed',
    // the specs that sign in, and their helpers; public.spec.ts and a11y.spec.ts stay
    ...[
      'account.spec',
      'auth',
      'feedback.spec',
      'global.setup',
      'layout.spec',
      'layout',
      'mfa.spec',
      'monkey.spec',
      'notes.spec',
      'prefs.spec',
      'register.spec',
      'sessions.spec',
      'smoke.spec',
      'tenant',
      'totp.test',
      'totp',
    ].map((name) => `e2e/${name}.ts`),
  ],
  packages: ['@pinia/nuxt', 'driver.js', 'pinia'],
  scripts: ['monkey'],
  texts: [
    'account',
    'auth',
    'dashboard',
    'feedback',
    'forgotPassword',
    'login',
    'mfa',
    'notes',
    'prefs',
    'register',
    'sessions',
    'setPassword',
  ],
}

/** Texts that stay, but describe the starter with Supabase. */
export const PLAIN_TEXTS: Record<SetName, Record<string, Record<string, string>>> = (() => {
  const en = {
    'footer.tagline': 'A batteries-included Nuxt starter for shipping fast.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.seoDescription':
      'A Nuxt starter with i18n, dark mode and observability, ready to grow.',
  }
  const sr = {
    'footer.tagline': 'Nuxt starter sa svime što je potrebno za brzo lansiranje.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.seoDescription':
      'Nuxt starter sa dva jezika, tamnom temom i praćenjem, spreman da raste.',
  }
  return {
    none: { en, sr },
    d1: {
      en: { ...en, 'auth.tagline': 'Nuxt starter' },
      sr: { ...sr, 'auth.tagline': 'Nuxt starter' },
    },
  }
})()

/** Files that stay, with marked lines of their own to drop. */
const MARKED_FILES = [
  '.env.example',
  'app/app.vue',
  'app/layouts/default.vue',
  'app/layouts/marketing.vue',
  'e2e/a11y.spec.ts',
  'e2e/account.spec.ts',
  'e2e/layout.spec.ts',
  'e2e/smoke.spec.ts',
  'forge.toml',
  'kit.config.ts',
  'layers/marketing/app/pages/index.vue',
  'layers/marketing/app/pages/pricing.vue',
  'nuxt.config.ts',
  'playwright.config.ts',
  'scripts/doctor.ts',
  'scripts/integrations.ts',
  'scripts/rename.mjs',
  'shared/types/index.ts',
  'vitest.config.ts',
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

/** In a made project the marks have done their work. */
export const dropMarkers = (text: string): string =>
  text.replace(/^[ \t]*(\/\/|#|<!--) \/?strip:(data|supabase)( -->)?\n/gm, '')

export function mergePackage(json: string, extra: string): string {
  const pkg = JSON.parse(json)
  const add = JSON.parse(extra)
  for (const key of ['scripts', 'dependencies', 'devDependencies'] as const) {
    if (!add[key]) continue
    pkg[key] = { ...pkg[key], ...add[key] }
    if (key !== 'scripts')
      pkg[key] = Object.fromEntries(
        Object.entries(pkg[key]).toSorted(([a], [b]) => a.localeCompare(b)),
      )
  }
  return `${JSON.stringify(pkg, null, 2)}\n`
}

export function applySet(dir: string, set: SetName) {
  const removals = set === 'none' ? [SUPABASE, DATA] : [SUPABASE]
  const tags = set === 'none' ? ['supabase', 'data'] : ['supabase']
  const all = (key: keyof Removal) => removals.flatMap((r) => r[key])
  const read = (file: string) => readFileSync(join(dir, file), 'utf8')
  const edit = (file: string, change: (text: string) => string) =>
    writeFileSync(join(dir, file), change(read(file)))

  if (set === 'd1') {
    cpSync(join(dir, 'sets/d1/layer'), join(dir, 'layers/d1'), { recursive: true })
    cpSync(join(dir, 'sets/d1/root'), dir, { recursive: true })
    edit('nuxt.config.ts', (text) => text.replace("'./layers/supabase',", "'./layers/d1',"))
    // Sentry's Node setup does not run on Workers, which log server errors themselves; the browser still reports
    rmSync(join(dir, 'sentry.server.config.ts'), { force: true })
  }
  // read before `sets` is removed
  const extra = set === 'd1' ? read('sets/d1/package.json') : '{}'
  const extraEnv = set === 'd1' ? `\n${read('sets/d1/env.example')}` : ''

  for (const path of [...all('layers').map((name) => `layers/${name}`), ...all('files')])
    rmSync(join(dir, path), { recursive: true, force: true })
  for (const file of MARKED_FILES)
    if (existsSync(join(dir, file)))
      edit(file, (text) => dropMarkers(tags.reduce(stripBlocks, text)))
  edit('nuxt.config.ts', (text) => dropLayers(text, all('layers')))
  edit('package.json', (text) =>
    mergePackage(dropPackageEntries(text, all('packages'), all('scripts')), extra),
  )
  edit('.env.example', (text) => `${text.trimEnd()}\n${extraEnv}`)
  for (const [locale, words] of Object.entries(PLAIN_TEXTS[set]))
    edit(`i18n/locales/${locale}.json`, (text) => dropTexts(text, all('texts'), words))
}
