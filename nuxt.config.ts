// https://nuxt.com/docs/api/configuration/nuxt-config
import { readFileSync } from 'node:fs'
const { version } = JSON.parse(readFileSync('./package.json', 'utf-8'))

// nuxt-csurf uses this string as the AES-256 key as-is: any length but 32 fails every request at runtime with
// "Invalid key length" (it took a production app down once). Fail the build instead.
const csrfSecret = process.env.NUXT_CSURF_ENCRYPT_SECRET
if (csrfSecret && csrfSecret.length !== 32)
  throw new Error(
    `NUXT_CSURF_ENCRYPT_SECRET must be exactly 32 characters (got ${csrfSecret.length}); openssl rand -base64 24`,
  )

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // Feature layers — each owns its pages/components/composables/server routes.
  // Shared foundation (auth, UI, layouts, stores, utils) lives in this root
  // project; types live in shared/ (#shared). See docs/adr/0005-nuxt-layers.md.
  extends: [
    // Design-system layer — theme tokens, fonts, brand chrome. The single source
    // of truth every app (this one, plus any future marketing/docs deploy) shares
    // so the UI can't drift. See DESIGN.md.
    './layers/ui',
    // The database: client, stores and data composables. Swap it to use another one.
    './layers/supabase',
    './layers/marketing',
    './layers/notes',
    './layers/admin',
    './layers/account',
    './layers/billing',
    './layers/email',
    './layers/analytics',
    './layers/feedback',
    './layers/tour',
    './layers/docs',
  ],
  modules: [
    '@nuxt/ui',
    // strip:data
    '@pinia/nuxt',
    // /strip:data
    '@nuxtjs/i18n',
    '@nuxtjs/sitemap',
    'nuxt-og-image',
    'nuxt-security',
    '@sentry/nuxt/module',
    // strip:vercel
    // Vercel telemetry, only in Vercel's builds: anywhere else its scripts are not served, and every page logs 404s
    ...(process.env.VERCEL ? ['@vercel/speed-insights', '@vercel/analytics'] : []),
    // /strip:vercel
  ],
  // Security headers + CSP (nuxt-security). CSP is nonce-based for scripts; the
  // external hosts our stack talks to are allowlisted per-directive. Its own
  // rate limiter is off — we use server/utils/rateLimit (Upstash/in-memory).
  // CSRF: token protection (double-submit, httpOnly secret cookie) via nuxt-csurf
  // on POST/PUT/PATCH — layered over the SameSite=Lax auth cookies. All app calls
  // carry the token automatically (plugins/csrf.client.ts); machine callers that
  // can't send it (webhooks, Sentry tunnel) are excluded via routeRules below.
  security: {
    rateLimiter: false,
    csrf: { methodsToProtect: ['POST', 'PUT', 'PATCH'] },
    headers: {
      crossOriginEmbedderPolicy: false, // would block cross-origin fonts/images
      contentSecurityPolicy: {
        'script-src': ["'self'", "'nonce-{{nonce}}'", "'strict-dynamic'"],
        'connect-src': [
          "'self'",
          'https://vitals.vercel-insights.com',
          // strip:analytics
          // PostHog ingest + assets (analytics layer). Harmless when disabled.
          'https://*.posthog.com',
          // /strip:analytics
        ],
        'img-src': [
          "'self'",
          'data:',
          'blob:',
          // strip:analytics
          'https://*.posthog.com',
          // /strip:analytics
        ],
        // PostHog session replay records via a web worker.
        'worker-src': ["'self'", 'blob:'],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'self'"],
      },
    },
  },
  // CSRF-exempt the machine callers: external webhooks (HMAC/secret-verified in
  // the handler) and the browser Sentry tunnel (Sentry's SDK uses its own
  // transport and can't send our token). Everything else stays protected.
  routeRules: {
    '/api/hooks/**': { csurf: false },
    '/api/sentry': { csurf: false },
  },
  // Public site identity for SEO/sitemap/canonical. Override in prod with
  // NUXT_PUBLIC_SITE_URL (nuxt-site-config reads it automatically).
  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'https://example.com',
    name: 'GStack',
  },
  // Advertise exactly the public marketing pages — authenticated app routes stay
  // out. Explicit list (auto-discovery off) so the sitemap is predictable.
  sitemap: {
    excludeAppSources: true,
    urls: [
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
    ],
  },
  i18n: {
    locales: [
      { code: 'sr', language: 'sr-Latn', name: 'Srpski', file: 'sr.json' },
      { code: 'en', language: 'en', name: 'English', file: 'en.json' },
    ],
    defaultLocale: 'en',
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
  },
  nitro: {
    compressPublicAssets: true,
  },
  sourcemap: {
    // 'hidden' generates maps for Sentry upload without referencing them in the bundle.
    client: 'hidden',
  },
  runtimeConfig: {
    // Server-only. Empty = the feature is off. Overridden by NUXT_* env vars.
    betterstackSourceToken: '',
    betterstackIngestUrl: '',
    resendKey: '',
    // Canonical public origin for building email links; empty = request origin.
    siteUrl: '',
    // strip:billing
    // Billing (Polar). Empty = billing off. See layers/billing + ADR-0001.
    polar: {
      accessToken: '',
      webhookSecret: '',
      server: 'sandbox', // 'sandbox' | 'production'
      // Provider price ids per plan id (from your Polar dashboard).
      pricePro: '',
      priceEnterprise: '',
    },
    // /strip:billing
    public: {
      // shown on /contact; set NUXT_PUBLIC_CONTACT_EMAIL
      contactEmail: 'hello@example.com',
      // One-click demo logins on /login (the seeded demo tenant; NUXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true). Off by default.
      showDemoAccounts: false,
      version,
      // strip:billing
      // Show billing UI + wire pricing CTAs to checkout. Off until Polar is set.
      billingEnabled: false,
      // /strip:billing
      // strip:notifications
      // Notifications (in-app feed + bell + transactional emails) off by default —
      // flip NUXT_PUBLIC_NOTIFICATIONS_ENABLED=true to enable the whole subsystem.
      notificationsEnabled: false,
      // /strip:notifications
      // strip:feedback
      // Self-hosted feedback widget (submits to the feedback table). Off by default.
      feedbackEnabled: false,
      // /strip:feedback
      // strip:tour
      // First-run onboarding tour (driver.js). Off by default. See layers/tour.
      tourEnabled: false,
      // /strip:tour
      // Sentry DSN is public-safe by design (write-only ingest key). Replace with
      // your own project's DSN.
      sentryDsn: '',
      // strip:analytics
      // PostHog product analytics + feature flags. Off until a key is set AND the
      // flag is on. See layers/analytics. Key is public-safe (write-only ingest).
      posthog: {
        enabled: false,
        key: '',
        host: 'https://us.i.posthog.com',
        // Session replay records user sessions — off by default (privacy + cost).
        sessionReplay: false,
      },
      // /strip:analytics
    },
  },
  sentry: {
    // Fill in your Sentry org/project; SENTRY_AUTH_TOKEN gates the source-map upload at build. The SDK bundles
    // sentry.server.config.ts into the Nitro build, so serverless errors are captured without a preload.
    org: '',
    project: '',
  },
})
