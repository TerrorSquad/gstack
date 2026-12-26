// strip:data
import type { Page } from '@playwright/test'
// What `kit-test` runs, and for which changes. See packages/kit/README.md.
import type { Config } from 'gstack-kit/config'

import { existsSync, readFileSync } from 'node:fs'
// /strip:data

// where the browser tests' server listens; E2E_PORT moves it, so two checkouts can test at once
const port = process.env.E2E_PORT ?? '3010'
let warm = '/'
// strip:data
warm = '/login' // the heaviest page: the dev server compiles it before the first spec
// /strip:data

// strip:data
// a screen behind sign-in, with the session `pnpm test:e2e` saved
const signedIn = (path: string) => ({
  name: path.slice(1).replaceAll('/', '-'),
  open: async (page: Page) => {
    if (existsSync('e2e/.auth.json')) {
      await page.context().addCookies(JSON.parse(readFileSync('e2e/.auth.json', 'utf8')).cookies)
    }
    await page.goto(path)
  },
})
// /strip:data

export default {
  // `pnpm look`: every screen in both themes into .kit-look/ (sheet.png); `PHONE=1 pnpm look` at phone width.
  // Add a screen when you add a page.
  screens: {
    url: `http://localhost:${port}`,
    viewport: process.env.PHONE ? { width: 360, height: 780 } : undefined,
    // `pnpm screenshots` keeps them for the README; `pnpm look` leaves them out of git
    out: process.env.LOOK_OUT,
    list: [
      { name: 'home', open: '/' },
      // strip:pricing
      '/pricing',
      // /strip:pricing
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
      '/login',
      '/register',
      signedIn('/dashboard'),
      signedIn('/notes'),
      signedIn('/notes/new'),
      signedIn('/account'),
      // strip:admin
      signedIn('/admin'),
      // /strip:admin
      // /strip:data
    ],
  },

  // `pnpm ship "Title"`: checks, pull request, merge, tag, deploy, and a look that the new version is live.
  ship: {
    deploy: 'pnpm deploy:prod',
    // the address of the live site: its pages carry the version
    live: '',
  },

  // What `kit-check` looks for. Rules of this project alone go in `forbid` and `require`.
  checks: {
    forbid: [
      {
        files: '{app,layers/*/app}/**/*.vue',
        except: 'app/components/OgImage/**',
        pattern:
          /\b(?:text|bg|border|ring|fill|stroke|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b|#[0-9a-fA-F]{6}\b/,
        why: 'take the colour from a token (text-muted, text-primary, color="error"): a fixed one is right in one theme only',
      },
      {
        files: '{app,layers/*/app}/**/*.{vue,css}',
        pattern: /\btransition-all\b|transition:\s*all\b/,
        why: 'name the properties that change',
      },
      {
        files: '{app,layers/*/app}/**/*.{ts,vue}',
        except: '{app/composables/useDraft.ts,layers/tour/app/composables/useOnboardingTour.ts}',
        pattern: /\b(?:local|session)Storage\./,
        why: 'browser storage throws in private windows and outlives sign-out: use useDraft, or a composable that handles both',
      },
      {
        files: '{app,layers/*/app,i18n}/**/*.{ts,vue,json}',
        pattern: / — /,
        why: 'no spaced long dashes in what people read: use a full stop, colon or comma',
      },
      {
        files: 'i18n/locales/*.json',
        pattern: /(?<!\{')@(?!'\})/,
        why: "vue-i18n reads @ as a link to another message and fails: write {'@'}",
      },
      {
        // pnpm has commands of its own by these names, and they win: `pnpm setup` edits the shell's profile
        files: '{README,SETUP,CLAUDE,CONTRIBUTING}.md',
        pattern: /pnpm (setup|doctor)\b/,
        why: 'write `pnpm run setup` / `pnpm run doctor`: without `run`, pnpm runs its own command',
      },
      {
        files: '{site,scripts}/**/*.{md,vue,ts}',
        pattern: /pnpm (setup|doctor)\b/,
        why: 'write `pnpm run setup` / `pnpm run doctor`: without `run`, pnpm runs its own command',
      },
      // strip:supabase
      {
        files: '{app,layers}/**/*.vue',
        pattern: /useSupabase|database\.types/,
        why: 'a page reaches data through a composable or a store, so it does not care which database there is',
      },
      {
        files: '{app,server,layers/*/app,layers/*/server}/**/*.{ts,vue}',
        // the database layer, and the two features that exist only with it
        except: 'layers/{supabase,admin,billing}/**',
        pattern: /useSupabase|serverSupabase|#supabase|database\.types/,
        why: 'Supabase code lives in layers/supabase, which a project on another database replaces',
      },
      // /strip:supabase
    ],
    envExample: true,
    // strip:vercel
    ignoreFile: { file: '.vercelignore', lines: ['.env*'] },
    // /strip:vercel
    // strip:supabase
    migrationOrder: true,
    // /strip:supabase
    // strip:supabase
    supabaseHoles: true,
    // /strip:supabase
    // strip:admin
    apiKeysReveal: true,
    // /strip:admin
    i18n: { reference: 'sr' },
    i18nKeys: true,
    intlLocale: true,
    localeImports: true,
    vueTemplates: true,
    layerImports: true,
    // formFieldIds is left off: the pages here with a top-level await label their fields correctly in a production
    // build (checked 2026-12-25), so the bug it guards against does not happen here.
    e2eProjects: {
      configs: [
        'playwright.config.ts',
        // strip:supabase
        'playwright.prod.config.ts',
        // /strip:supabase
      ],
    },
    changelogDupes: true,
  },

  // What the build may weigh (`pnpm size`), in KB gzipped. All chunks, lazy ones too: 560 KB of JS and 32 KB of CSS
  // on 2026-12-25.
  size: {
    dir: '.output/public',
    budgets: [
      { name: 'js', files: '_nuxt/**/*.js', warn: 620, total: 700 },
      { name: 'one chunk', files: '_nuxt/**/*.js', each: 340 },
      { name: 'css', files: '_nuxt/**/*.css', total: 45 },
    ],
  },

  // The dev server the browser tests use: `pnpm e2e:server` (re)starts it, and playwright.config.ts takes its env.
  serve: {
    e2e: {
      run: `pnpm dev --port ${port}`,
      url: `http://localhost:${port}${warm}`,
      env: {
        NUXT_IGNORE_LOCK: '1',
        PORT: port,
        NITRO_PORT: port,
        // strip:d1
        // the specs sign in far more often than a person; wrangler hands these on only when told to
        NUXT_AUTH_RATE_LIMIT: 'off',
        CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
        // /strip:d1
        // strip:data
        // feedback and the bell are off by default; the specs need to reach them
        // strip:feedback
        NUXT_PUBLIC_FEEDBACK_ENABLED: 'true',
        // /strip:feedback
        // strip:notifications
        NUXT_PUBLIC_NOTIFICATIONS_ENABLED: 'true',
        // /strip:notifications
        // strip:tour
        // a project that keeps the tour has it on in `.env`, and it opens over what the specs click
        NUXT_PUBLIC_TOUR_ENABLED: 'false',
        // /strip:tour
        NUXT_PUBLIC_SHOW_DEMO_ACCOUNTS: 'true',
        // /strip:data
      },
      // a long-running dev server's cache can serve modules that are gone
      clear: ['node_modules/.cache/vite'],
    },
  },
  // Everything green before a merge (`pnpm verify`).
  verify: [
    'pnpm fmt:check',
    'pnpm lint',
    'pnpm typecheck',
    'pnpm test:coverage',
    // strip:supabase
    // the database's own rules (supabase/tests), against the running local database
    'pnpm supabase test db',
    // /strip:supabase
    // strip:template
    'pnpm --filter gstack-kit test',
    'pnpm check:no-data',
    'pnpm check:d1',
    // /strip:template
    // a production build hydrates differently from the dev server: ids once changed there and labels came loose
    'pnpm build',
    'CI=1 pnpm exec playwright test --project=a11y',
    { serve: 'e2e', run: ['pnpm test:e2e'] },
  ],

  // `kit-assets` draws the icons from public/favicon.svg. The social image is nuxt-og-image's here, so no card.
  assets: { background: '#d97706' },

  // `pnpm film`: a short video of the public pages into .kit-film/film.mp4.
  film: {
    url: 'http://localhost:3010',
    scenes: [
      {
        name: 'home',
        open: '/',
        seconds: 4,
        caption: 'One starting point for a web project',
        still: true,
        act: async (page) => {
          await page.mouse.move(640, 400, { steps: 20 })
          for (let i = 0; i < 12; i++)
            // a scroll the eye can follow: one step after another
            // oxlint-disable-next-line no-await-in-loop
            await page.mouse.wheel(0, 90).then(() => page.waitForTimeout(160))
        },
      },
      // strip:pricing
      {
        name: 'pricing',
        open: '/pricing',
        seconds: 3,
        caption: 'Keep what you need, remove the rest',
      },
      // /strip:pricing
    ],
  },

  // What `kit-test` runs.
  alias: { '~': 'app', '@': 'app', '#shared': 'shared' },
  everything: ['package.json', 'pnpm-lock.yaml', '*.config.*', 'tsconfig.json', 'i18n/**'],
  ignore: ['**/*.md', 'docs/**', 'site/**', '.claude/**', 'LICENSE'],
  suites: [
    {
      name: 'unit',
      run: ['pnpm', 'exec', 'vitest', 'run'],
      tests: ['{app,server,shared,layers,scripts}/**/*.test.ts', 'e2e/*.test.ts'],
    },
    { name: 'types', run: ['pnpm', 'typecheck'] },
    // strip:template
    // The app must still build in the variants `pnpm run setup` makes.
    {
      name: 'no-data',
      run: ['pnpm', 'check:no-data'],
      when: ['{app,layers,shared,server}/**', 'scripts/{strip,check-set}.ts', 'nuxt.config.ts'],
    },
    {
      name: 'd1',
      run: ['pnpm', 'check:d1'],
      when: ['{app,layers,shared,server,sets}/**', 'scripts/{strip,check-set}.ts'],
    },
    // every choice, when the thing that makes them changes; needs the local Supabase up, so not in the pre-push hook
    {
      name: 'sets',
      run: ['pnpm', 'check:sets'],
      when: ['scripts/{strip,check-set}.ts', 'sets/**'],
      hook: false,
    },
    { name: 'kit', run: ['pnpm', '--filter', 'gstack-kit', 'test'], when: ['packages/kit/**'] },
    // /strip:template
    // Needs the local database up and seeded, so not in the pre-push hook.
    {
      name: 'e2e',
      run: ['pnpm', 'exec', 'playwright', 'test', '--pass-with-no-tests'],
      tests: ['e2e/**/*.spec.ts'],
      // No source path is mapped yet: a changed spec runs itself, any other source file runs them all.
      map: [],
      hook: false,
    },
  ],
} satisfies Config
