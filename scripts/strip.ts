// Makes a project out of the starter, in place: with the data, hosting and features that were picked, and without the
// rest. Files, packages, scripts, settings and texts go; lines that stay in a file they share sit between `strip:<tag>`
// and `/strip:<tag>` comments. A tag is `data` (only with some database), `supabase` (only with Supabase), `d1` (only with D1), `vercel`
// (only on Vercel), `template` (only in the starter itself) or a feature's name (only with that feature).
// `pnpm run setup` asks and does it; `pnpm check:sets` proves what each choice leaves is a working project.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export type Data = 'supabase' | 'd1' | 'none'
export type Host = 'vercel' | 'cloudflare'

/** Where each kind of data has been tested to run. */
export const HOSTS: Record<Data, Host[]> = {
  supabase: ['vercel'],
  d1: ['cloudflare'],
  none: ['cloudflare', 'vercel'],
}

interface Removal {
  layers?: string[]
  files?: string[]
  packages?: string[]
  scripts?: string[]
  /** Text groups (the part of a key before its first dot) and whole keys. */
  texts?: string[]
}

interface Feature extends Removal {
  label: string
  /** The kinds of data it exists with. */
  with: Data[]
  /** The id in scripts/integrations.ts, for a feature that is also switched on by a setting. */
  flag?: string
}

const EVERY: Data[] = ['supabase', 'd1', 'none']
const DATABASE: Data[] = ['supabase', 'd1']

export const FEATURES = {
  pricing: {
    label: 'Pricing page',
    with: EVERY,
    files: ['layers/marketing/app/pages/pricing.vue', 'layers/marketing/app/utils/plans.ts'],
    texts: ['pricing', 'nav.pricing', 'landing.ctaSecondary'],
  },
  terms: {
    label: 'Terms of service page',
    with: EVERY,
    files: ['layers/marketing/app/pages/terms.vue'],
    texts: ['footer.terms'],
  },
  changelog: {
    label: "What's new page",
    with: EVERY,
    files: ['app/pages/changelog.vue', 'app/utils/changelog.ts', 'app/utils/changelog.test.ts'],
    texts: ['changelog', 'footer.changelog'],
  },
  roadmap: {
    label: 'Roadmap page',
    with: EVERY,
    files: ['app/pages/roadmap.vue', 'app/utils/roadmap.ts', 'app/utils/roadmap.test.ts'],
    texts: ['roadmap', 'footer.roadmap'],
  },
  analytics: {
    label: 'PostHog analytics and feature flags',
    with: EVERY,
    flag: 'posthog',
    layers: ['analytics'],
    packages: ['posthog-js'],
  },
  feedback: {
    label: 'Feedback button and its admin list',
    with: DATABASE,
    flag: 'feedback',
    layers: ['feedback'],
    files: [
      'e2e/feedback.spec.ts',
      'e2e/d1-feedback.spec.ts',
      'layers/supabase/app/composables/useFeedback.ts',
      'layers/d1/app/composables/useFeedback.ts',
      'layers/d1/server/api/feedback',
      'app/plugins/reportErrors.client.ts',
      'app/utils/report.ts',
      'app/utils/report.test.ts',
      'app/utils/screenshot.ts',
      'scripts/inbox.ts',
      'scripts/inboxPrint.ts',
    ],
    scripts: ['inbox'],
    texts: ['feedback', 'nav.feedback'],
  },
  tour: {
    label: 'First-run tour',
    with: DATABASE,
    flag: 'tour',
    layers: ['tour'],
    packages: ['driver.js'],
  },
  docs: {
    label: 'Help pages written in Markdown',
    with: EVERY,
    layers: ['docs'],
    files: ['e2e/docs.spec.ts', 'docs/adr/0008-help-pages-from-markdown.md'],
    packages: ['marked'],
    texts: ['docs', 'footer.help', 'nav.help'],
  },
  admin: {
    label: 'Admin page: people, invites, API keys',
    with: ['supabase'],
    layers: ['admin'],
    files: [
      'e2e/api-keys.spec.ts',
      'layers/supabase/server/api/v1',
      'layers/supabase/server/utils/apiKey.ts',
      'layers/supabase/server/utils/requireAdmin.ts',
      'layers/supabase/server/utils/tenantNotes.ts',
    ],
    packages: ['@nuxtjs/mcp-toolkit', 'zod', '@modelcontextprotocol/sdk'],
    texts: ['admin', 'apiKeys', 'nav.admin'],
  },
  billing: {
    label: 'Billing with Polar',
    with: ['supabase'],
    flag: 'billing',
    layers: ['billing'],
    files: ['docs/adr/0001-payments-provider.md'],
    texts: [
      'billing',
      'nav.billing',
      'errors.billingOff',
      'errors.noSubscription',
      'errors.subscription',
    ],
  },
  notifications: {
    label: 'Notification bell and mail',
    with: ['supabase'],
    flag: 'notifications',
    // the layer stays: the sign-in mail templates are made from its shell
    files: [
      'app/components/NotificationBell.vue',
      'layers/supabase/app/stores/notifications.ts',
      'layers/supabase/server/api/hooks/notification-email.post.ts',
      'layers/email/app',
      'layers/email/emails',
      'layers/email/server/api',
      'layers/email/server/utils/emails.ts',
      'layers/email/server/utils/emails.copy.ts',
      'layers/email/server/utils/emails.test.ts',
      'layers/email/server/utils/emails.copy.test.ts',
    ],
    packages: ['@vue-email/components', '@vue-email/render', 'date-fns'],
    texts: [
      'notifications',
      'landing.features.notifications.title',
      'landing.features.notifications.body',
      'pricing.feature.notifications',
    ],
  },
} satisfies Record<string, Feature>

export type FeatureId = keyof typeof FEATURES

export interface Choice {
  data: Data
  host: Host
  features: FeatureId[]
}

export const TAGS = ['data', 'supabase', 'd1', 'vercel', 'template', ...Object.keys(FEATURES)]

const feature = (id: FeatureId): Feature => FEATURES[id]

export const featuresFor = (data: Data): FeatureId[] =>
  (Object.keys(FEATURES) as FeatureId[]).filter((id) => feature(id).with.includes(data))

/** What is wrong with a choice; nothing means it can be made. */
export function checkChoice({ data, host, features }: Choice): string[] {
  const errors: string[] = []
  if (!(data in HOSTS)) return [`data is one of ${Object.keys(HOSTS).join(', ')}, not ${data}`]
  if (!HOSTS[data].includes(host))
    errors.push(`${data} runs on ${HOSTS[data].join(' or ')}, not ${host}`)
  for (const id of features) {
    if (!(id in FEATURES)) errors.push(`no feature called ${id}`)
    else if (!feature(id).with.includes(data))
      errors.push(`${id} needs ${feature(id).with.includes('d1') ? 'a database' : 'supabase'}`)
  }
  if (features.includes('billing') && data === 'supabase' && !features.includes('pricing'))
    errors.push('billing needs pricing')
  return errors
}

/** What exists only with Supabase. */
const SUPABASE: Removal = {
  layers: ['supabase', 'email'],
  files: [
    'shared/types/database.types.ts',
    'supabase',
    'playwright.prod.config.ts',
    'e2e/prod-smoke.spec.ts',
    'e2e/tenant-isolation.spec.ts',
    '.github/workflows/a11y.yml',
    'scripts/seed/seed.ts',
    'scripts/gen-auth-templates.ts',
    'scripts/env-shadow.ts',
    'scripts/env-shadow.test.ts',
    'scripts/vercel-keys.mjs',
  ],
  packages: ['@faker-js/faker', '@nuxtjs/supabase', '@supabase/supabase-js', 'dotenv', 'supabase'],
  scripts: [
    'db:reset',
    'db:types',
    'deploy:prod',
    'gen:auth-templates',
    'seed',
    'smoke:prod',
    'supabase',
    'vercel:keys',
  ],
  texts: ['landing.features.tenancy.title', 'landing.features.tenancy.body'],
}

/** What goes with any database. */
const DATA: Removal = {
  layers: ['account', 'notes'],
  files: [
    'app/layouts/default.vue',
    'app/middleware/auth.global.ts',
    'app/pages/auth',
    'app/pages/login.vue',
    'app/pages/register.vue',
    'app/pages/dashboard.vue',
    'app/components/AuthShell.vue',
    'app/components/PasswordInput.vue',
    'app/components/ShortcutsHelp.vue',
    'app/composables/useUiPrefs.ts',
    'app/composables/useDraft.ts',
    'app/composables/useUndoableDelete.ts',
    'e2e/api-access.spec.ts',
    'app/plugins/idleLogout.client.ts',
    'app/plugins/uiPrefs.client.ts',
    'app/utils/password.ts',
    'scripts/seed',
    // the specs that sign in, and their helpers; public.spec.ts and a11y.spec.ts stay
    ...[
      'account.spec',
      'auth',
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
  packages: ['@pinia/nuxt', 'pinia'],
  scripts: ['monkey'],
  texts: [
    'landing.features.auth.title',
    'landing.features.auth.body',
    'account',
    'auth',
    'dashboard',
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

/** What exists only on Vercel. */
const VERCEL: Removal = {
  files: ['vercel.json', '.vercelignore', 'scripts/vercel-keys.mjs'],
  packages: ['@vercel/analytics', '@vercel/speed-insights'],
  scripts: ['vercel:keys'],
}

/** What is the starter's own, and no project's. */
const TEMPLATE: Removal = {
  files: [
    'site',
    // the decision records the code points to stay
    'docs/gstack.md',
    'docs/roadmap.md',
    'docs/screenshots',
    'docs/social',
    'docs/superpowers',
    'docs/adr/README.md',
    'docs/adr/0002-data-layer.md',
    'docs/adr/0004-distribution-github-template.md',
    'docs/adr/0007-variants-remove-what-is-not-picked.md',
    'docs/adr/0009-cf-for-static-wrangler-for-d1.md',
    'sets',
    'packages',
    'SETUP.md',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    '.release-please-manifest.json',
    'release-please-config.json',
    '.github/workflows/release-please.yml',
    '.github/workflows/a11y.yml',
    'e2e/screenshots.spec.ts',
    '.claude/skills/work-ticket',
    '.github/ISSUE_TEMPLATE',
    'scripts/check-set.ts',
    'scripts/rename.mjs',
    'scripts/setup.ts',
    'scripts/setup.test.ts',
    'scripts/strip.ts',
    'scripts/strip.test.ts',
  ],
  scripts: ['check:d1', 'check:no-data', 'check:sets', 'screenshots', 'setup'],
}

/** Texts that stay, but describe the starter with Supabase. */
export const PLAIN_TEXTS: Record<Data, Record<string, Record<string, string>>> = (() => {
  const en = {
    'footer.tagline': 'A batteries-included Nuxt starter for shipping fast.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.heroTitle': 'Your product, not your boilerplate',
    'landing.features.observability.body':
      'Error tracking and log forwarding, switched on with one setting.',
    'landing.seoDescription':
      'A Nuxt starter with i18n, dark mode and observability, ready to grow.',
  }
  const sr = {
    'footer.tagline': 'Nuxt starter sa svime što je potrebno za brzo lansiranje.',
    'landing.heroEyebrow': 'Nuxt starter',
    'landing.heroTitle': 'Vaš proizvod, a ne boilerplate',
    'landing.features.observability.body':
      'Praćenje grešaka i prosleđivanje logova, uključuju se jednim podešavanjem.',
    'landing.seoDescription':
      'Nuxt starter sa dva jezika, tamnom temom i praćenjem, spreman da raste.',
  }
  // the hero names what is there: a site has no sign-in
  const wired = {
    en: 'Two languages, light and dark, accessibility checks and tests are wired up and ready.',
    sr: 'Dva jezika, svetla i tamna tema, provere pristupačnosti i testovi su spremni.',
  }
  const signIn = {
    en: 'Sign-in, two languages, accessibility checks and tests are wired up and ready.',
    sr: 'Prijava, dva jezika, provere pristupačnosti i testovi su spremni.',
  }
  return {
    supabase: {},
    none: {
      en: {
        ...en,
        'landing.heroSubtitle': wired.en,
        'landing.seoTitle': 'A head start for your site',
      },
      sr: {
        ...sr,
        'landing.heroSubtitle': wired.sr,
        'landing.seoTitle': 'Brži početak za vaš sajt',
      },
    },
    d1: {
      en: {
        ...en,
        'auth.featureAuth': 'Sign-in, roles and two-factor codes',
        'auth.featureBatteries': 'Two languages, light and dark',
        'auth.tagline': 'Nuxt starter',
        'landing.heroSubtitle': signIn.en,
        'landing.seoTitle': 'A head start for your app',
      },
      sr: {
        ...sr,
        'auth.featureAuth': 'Prijava, uloge i dvofaktorski kodovi',
        'auth.featureBatteries': 'Dva jezika, svetla i tamna tema',
        'auth.tagline': 'Nuxt starter',
        'landing.heroSubtitle': signIn.sr,
        'landing.seoTitle': 'Brži početak za vašu aplikaciju',
      },
    },
  }
})()

export function stripBlocks(source: string, tag: string): string {
  const open = new RegExp(`^\\s*(//|<!--|#) strip:${tag}\\b`)
  const close = new RegExp(`^\\s*(//|<!--|#) /strip:${tag}\\b`)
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

/** `drop` holds group names (`billing`) and whole keys (`nav.billing`). */
export function dropTexts(json: string, drop: string[], words: Record<string, string>): string {
  const texts: Record<string, string> = JSON.parse(json)
  for (const key of Object.keys(texts))
    if (drop.includes(key) || drop.includes(key.split('.')[0]!)) delete texts[key]
  for (const [key, text] of Object.entries(words)) {
    if (!(key in texts)) throw new Error(`no text ${key} to reword`)
    texts[key] = text
  }
  return `${JSON.stringify(texts, null, 2)}\n`
}

/** In a made project the marks have done their work. */
export const dropMarkers = (text: string): string =>
  text.replace(/^[ \t]*(\/\/|#|<!--) \/?strip:[a-z0-9-]+( -->)?\n/gm, '')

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

const SKIPPED = new Set([
  'node_modules',
  '.git',
  '.nuxt',
  '.output',
  '.data',
  '.wrangler',
  '.cloudflare',
  'coverage',
  'test-results',
])
const BINARY = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|mp4|zip|pdf)$/i

/** The project's own files, as paths from its root. */
export function walk(root: string, dir = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : walk(root, path)
    return entry.isFile() ? [relative(root, path)] : []
  })
}

const files = (dir: string) => ({
  read: (file: string) => readFileSync(join(dir, file), 'utf8'),
  edit: (file: string, change: (text: string) => string) =>
    writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8'))),
})

function remove(dir: string, removals: Removal[]) {
  const { edit } = files(dir)
  const all = (key: keyof Removal) => removals.flatMap((r) => r[key] ?? [])
  for (const path of [...all('layers').map((name) => `layers/${name}`), ...all('files')])
    rmSync(join(dir, path), { recursive: true, force: true })
  edit('nuxt.config.ts', (text) => dropLayers(text, all('layers')))
  edit('package.json', (text) => dropPackageEntries(text, all('packages'), all('scripts')))
}

/** Drops the marked blocks of `tags` from every file that has one. `last` also removes the marks that are left. */
function unmark(dir: string, tags: string[], last: boolean) {
  const { read, edit } = files(dir)
  for (const file of walk(dir)) {
    if (BINARY.test(file) || !read(file).includes('strip:')) continue
    edit(file, (text) => {
      const kept = tags.reduce(stripBlocks, text)
      return last ? dropMarkers(kept) : kept
    })
  }
}

/** The app with the picked data, hosting and features. `dir` is a copy of the starter, or a project made from it. */
export function applyChoice(dir: string, choice: Choice) {
  const errors = checkChoice(choice)
  if (errors.length) throw new Error(errors.join('; '))
  const { data, host, features } = choice
  const { read, edit } = files(dir)
  const merge = (file: string) => edit('package.json', (text) => mergePackage(text, file))

  // what a set brings, read before the sets are removed
  const sets = [
    ...(data === 'd1' ? ['d1'] : []),
    ...(data === 'none' && host === 'cloudflare' ? ['none-cloudflare'] : []),
  ]
  const added = sets.map((name) => ({
    name,
    pkg: read(`sets/${name}/package.json`),
    env: existsSync(join(dir, `sets/${name}/env.example`)) ? read(`sets/${name}/env.example`) : '',
    guide: existsSync(join(dir, `sets/${name}/CLAUDE.md`)) ? read(`sets/${name}/CLAUDE.md`) : '',
  }))
  for (const { name } of added) {
    if (existsSync(join(dir, `sets/${name}/layer`)))
      cpSync(join(dir, `sets/${name}/layer`), join(dir, `layers/${name}`), { recursive: true })
    cpSync(join(dir, `sets/${name}/root`), dir, { recursive: true })
  }
  if (data === 'd1') {
    edit('nuxt.config.ts', (text) => text.replace("'./layers/supabase',", "'./layers/d1',"))
    // Sentry's Node setup does not run on Workers, which log server errors themselves; the browser still reports
    rmSync(join(dir, 'sentry.server.config.ts'), { force: true })
  }

  const dropped = (Object.keys(FEATURES) as FeatureId[]).filter((id) => !features.includes(id))
  const removals: Removal[] = dropped.map(feature)
  const tags: string[] = [...dropped]
  if (data !== 'supabase') {
    removals.push(SUPABASE)
    tags.push('supabase')
  }
  if (data === 'none') {
    removals.push(DATA)
    tags.push('data')
  }
  if (data !== 'd1') tags.push('d1')
  if (host !== 'vercel') {
    removals.push(VERCEL)
    tags.push('vercel')
  }
  remove(dir, removals)
  unmark(dir, tags, false)

  for (const { pkg } of added) merge(pkg)
  if (data === 'none' && host === 'vercel')
    merge(JSON.stringify({ scripts: { 'deploy:prod': 'pnpm dlx vercel deploy --prod --yes' } }))
  for (const { guide } of added)
    if (guide) edit('CLAUDE.md', (text) => `${text.trimEnd()}\n\n${guide}`)
  for (const { env } of added)
    if (env) edit('.env.example', (text) => `${text.trimEnd()}\n\n${env}`)
  const drop = removals.flatMap((r) => r.texts ?? [])
  for (const locale of ['en', 'sr'])
    edit(`i18n/locales/${locale}.json`, (text) =>
      dropTexts(text, drop, PLAIN_TEXTS[data][locale] ?? {}),
    )
}

export interface Project {
  name: string
  choice: Choice
  /** Where the project takes the shared scripts package from. */
  kit: string
  today: string
  about?: About
}

/** Takes what only the starter has, and writes what is the project's own. Run after `applyChoice`. */
export function leaveTemplate(dir: string, { name, choice, kit, today, about = {} }: Project) {
  const { edit } = files(dir)
  remove(dir, [TEMPLATE])
  unmark(dir, ['template'], true)
  // where blocks went from a guide, one blank line stays
  for (const file of walk(dir).filter((f) => f.endsWith('.md')))
    edit(file, (text) => text.replace(/\n{3,}/g, '\n\n'))
  edit('package.json', (text) => {
    const pkg = JSON.parse(
      mergePackage(
        text,
        JSON.stringify({
          scripts: { screenshots: 'LOOK_OUT=docs/screenshots kit-serve e2e -- kit-look' },
          devDependencies: { 'gstack-kit': kit },
        }),
      ),
    )
    // the starter's line is not the project's
    pkg.description = about.description || undefined
    pkg.homepage = about.homepage || undefined
    return `${JSON.stringify(pkg, null, 2)}\n`
  })
  if (about.open) writeFileSync(join(dir, 'CONTRIBUTING.md'), CONTRIBUTING)
  else
    for (const file of ['SECURITY.md', 'CODE_OF_CONDUCT.md'])
      rmSync(join(dir, file), { force: true })
  edit('pnpm-workspace.yaml', (text) => text.replace(/^(#.*\n)*packages:\n( +- .*\n)+\n/m, ''))
  if (existsSync(join(dir, 'vercel.json')))
    writeFileSync(
      join(dir, 'vercel.json'),
      '{\n  "$schema": "https://openapi.vercel.sh/vercel.json"\n}\n',
    )
  if (choice.features.includes('changelog'))
    edit('app/utils/changelog.ts', (text) => firstChangelog(text, name, today))
  if (choice.features.includes('roadmap')) edit('app/utils/roadmap.ts', firstRoadmap)
  // the starter keeps search engines out of its own demo; a project wants its public pages found
  writeFileSync(join(dir, 'public/robots.txt'), 'User-Agent: *\nDisallow: /api/\n')
  const slug: string = JSON.parse(files(dir).read('package.json')).name
  writeFileSync(join(dir, 'README.md'), readme(name, slug, choice, about))
}

/** The starter's history is not the project's. */
export const firstChangelog = (source: string, name: string, today: string): string =>
  `${source.slice(0, source.indexOf('export const CHANGELOG_ENTRIES')).replace(/^const fix = .*\n/m, '')}export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: '${today}',
    title: 'First version',
    highlights: [feature(${JSON.stringify(`The first version of ${name}.`)})],
  },
]
`

export const firstRoadmap = (source: string): string =>
  `${source.slice(0, source.indexOf('export const ROADMAP_ITEMS'))}export const ROADMAP_ITEMS: RoadmapItem[] = [
  {
    status: 'planned',
    title: 'Your first item',
    description: 'What you mean to build next.',
  },
]
`

const STACK: Record<Data, string> = {
  supabase: 'Nuxt 4, Supabase (Postgres and sign-in) and Vercel',
  d1: 'Nuxt 4, Better Auth and Cloudflare D1 on Workers',
  none: 'Nuxt 4, static pages with no database',
}

const RUN: Record<Data, string[]> = {
  supabase: [
    'cp .env.example .env',
    'pnpm supabase start   # put the values it prints in .env',
    'pnpm db:reset         # tables and a demo organisation',
    'pnpm dev',
  ],
  d1: ['cp .env.example .env    # set NUXT_AUTH_SECRET', 'pnpm db:migrate', 'pnpm dev'],
  none: ['pnpm dev'],
}

const CLOUDFLARE_SITE = 'Once: `pnpm exec cf auth login`. Then `pnpm deploy:prod`.'

const DEPLOY: Record<Data, string> = {
  supabase: 'Link both (`pnpm supabase link`, `vercel link`), then `pnpm deploy:prod`.',
  d1: 'Once: `pnpm exec wrangler d1 create SLUG`, put the id in `wrangler.jsonc`, and `wrangler secret put NUXT_AUTH_SECRET`. Then `pnpm deploy:prod`.',
  none: '`pnpm deploy:prod`.',
}

/** What `setup` knows about the project beyond what it is built on. */
export interface About {
  /** The one line that says what it is; `description` in package.json. */
  description?: string
  /** Where it is running; `homepage` in package.json. */
  homepage?: string
  /** `owner/name` on GitHub, from the remote. */
  repo?: string
  /** Public code: the sections for people who did not write it. */
  open?: boolean
}

/** A new project's README, with the same sections in the same order in every project. */
export const readme = (
  name: string,
  slug: string,
  { data, host, features }: Choice,
  { description, homepage, repo, open }: About = {},
): string => {
  const links = [
    ...(homepage ? [`[Live](${homepage})`] : []),
    '[Quick start](#quick-start)',
    '[What it does](#what-it-does)',
    '[Never](#what-it-will-never-do)',
    ...(open ? ['[Releases](../../releases)', '[Contributing](#contributing)'] : []),
  ]
  const badges =
    open && repo
      ? `
![Licence](https://img.shields.io/github/license/${repo})
![Latest release](https://img.shields.io/github/v/release/${repo})
![Node 26](https://img.shields.io/badge/node-26-339933)
`
      : ''
  const [second, caption] = data === 'none' ? ['contact', 'Contact'] : ['dashboard', 'Dashboard']
  const does = [
    data === 'none'
      ? '- **Public pages**: a start page, privacy and contact.'
      : '- **Sign-in and accounts**: email and password, with a page for your own settings.',
    ...(data === 'none' ? [] : ['- **Notes**: an example of a list of your own; replace it.']),
    ...features.map((id) => `- **${FEATURES[id].label}**`),
  ]
  const why = `## Why

The problem this solves, for whom, and what they use instead.

`
  const contributing = `
## Contributing

[How to contribute](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) ·
[Report a security hole](SECURITY.md) · [Decisions](docs/adr)

## License

[LICENSE](LICENSE)
`
  const deploy =
    data === 'none' && host === 'cloudflare' ? CLOUDFLARE_SITE : DEPLOY[data].replace('SLUG', slug)

  return `<div align="center">

<img src="public/favicon.svg" alt="" width="96" height="96">

# ${name}

${description ? `**${description}**\n\n` : ''}${STACK[data]}. Made from [gstack](https://github.com/TerrorSquad/gstack).

${links.join(' · ')}
${badges}
</div>

<!-- \`pnpm screenshots\` saves every screen, light and dark, into docs/screenshots/. Then show four:

| | |
| --- | --- |
| ![Start](docs/screenshots/home-light.png) | ![Start, dark](docs/screenshots/home-dark.png) |
| ![${caption}](docs/screenshots/${second}-light.png) | ![${caption}, dark](docs/screenshots/${second}-dark.png) |
-->

${open ? why : ''}## Quick start

\`\`\`sh
pnpm install
${RUN[data].join('\n')}
\`\`\`

The colours, fonts and logo are in \`layers/ui\` (\`DESIGN.md\`, Rebranding); the \`product-branding\` skill helps choose
them, and \`pnpm assets\` draws the icons from \`public/favicon.svg\`.

## What it does

<!-- A feature that ships is added here in the same change. -->

${does.join('\n')}

## What it will never do

<!-- A short list people can hold you to, with a test per line where one is possible. -->

- Ask another company's server for anything out of the box (\`e2e/public.spec.ts\`).
- Send, track or charge anything nobody switched on.

## Deploy and configure

${deploy}

Where it is built and hosted, set \`NUXT_PUBLIC_SITE_URL\` (the sitemap and shared links use it),
\`NUXT_PUBLIC_CONTACT_EMAIL\` (the contact page shows it) and \`NUXT_APP_SECRET\` (social images are signed with it;
the one in \`.env\` will do).

Before strangers use it, go through [docs/going-live.md](docs/going-live.md).

## Check it

\`pnpm verify\` runs everything that must be green before a merge; \`pnpm look\` photographs every screen.
${open ? contributing : ''}`
}

const CONTRIBUTING = `# Contributing

Start with [the quick start](README.md#quick-start). \`pnpm verify\` must pass before a merge.

- Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (\`feat:\`, \`fix:\`, \`docs:\`).
- A feature someone can see or use is added to the README's "What it does" in the same change.
- A security hole is reported privately: [SECURITY.md](SECURITY.md).
`
