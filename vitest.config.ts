import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Exclude Playwright e2e specs - vitest's default glob picks them up otherwise.
    // e2e/*.test.ts (vitest specs for e2e/fixtures.ts etc.) stay included.
    // `**/node_modules/**`, not `node_modules/**`: site/ is a standalone Nuxt
    // project with its own node_modules, and the anchored pattern let vitest
    // collect ~3.5k test files out of the docs site's dependencies.
    exclude: ['e2e/**/*.spec.ts', '**/node_modules/**', 'site/**', 'packages/**', 'sets/**'], // packages/ test themselves with node --test
    coverage: {
      provider: 'v8',
      all: true, // count every included file, even ones no test imports
      // Gate covers PURE-LOGIC units only (CLAUDE.md: unit tests are pure logic,
      // no DOM, no database). Platform-bound files (Vue/H3/database/browser APIs) and
      // CLI script entrypoints are covered by e2e or manual run, not unit tests,
      // so they're excluded rather than fake-mocked to hit a number.
      include: [
        'app/utils/**/*.ts',
        // strip:docs
        'layers/docs/app/utils/**/*.ts',
        // /strip:docs
        // strip:supabase
        'layers/supabase/app/utils/**/*.ts',
        // /strip:supabase
        'server/utils/**/*.ts',
        'layers/**/server/utils/**/*.ts',
      ],
      exclude: [
        '**/*.test.ts',
        'app/utils/download.ts', // browser DOM (createElement/click)
        // strip:feedback
        'app/utils/screenshot.ts', // canvas and screen capture; covered by e2e/feedback.spec.ts
        // /strip:feedback
        'app/utils/password.ts', // one constant, which the server's own settings repeat
        // strip:supabase
        'layers/supabase/server/utils/requireAdmin.ts', // H3 + Supabase server client
        // /strip:supabase
        'server/utils/rateLimit.ts', // getRedis/getLimiter/rateLimit need H3+Upstash; pure hit() is tested
        'layers/email/server/utils/emails.ts', // renders .vue templates
        'layers/billing/server/utils/billing.ts', // fetch/runtimeConfig methods; pure webhook logic is tested
        'app/utils/uiLocale.ts', // Nuxt UI locale objects (extendLocale)
        'layers/d1/server/utils/{auth,d1,mail,requireUser}.ts', // a project on D1: need H3 and its bindings
        // strip:supabase
        'layers/supabase/server/utils/apiKey.ts', // H3 + Supabase service role; covered by e2e/api-keys.spec.ts
        'layers/supabase/server/utils/tenantNotes.ts', // the same
        // /strip:supabase
      ],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
})
