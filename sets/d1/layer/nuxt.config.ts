// Everything in the app that talks to Cloudflare D1 and signs people in with Better Auth. It offers the pages the same
// store and composables as any database layer, and runs on Cloudflare Workers: the database is the `DB` binding in
// wrangler.jsonc, locally too.
export default defineNuxtConfig({
  nitro: {
    preset: 'cloudflare_module',
    cloudflare: { nodeCompat: true, deployConfig: false },
  },
  runtimeConfig: {
    /** NUXT_AUTH_SECRET: signs sessions. 32 characters or more. */
    authSecret: '',
    /** NUXT_AUTH_RATE_LIMIT=off turns sign-in limits off, for tests that sign in over and over. */
    authRateLimit: 'on',
    /** NUXT_RESEND_KEY: without it, mail is printed in the server's log. */
    resendKey: '',
    mailFrom: 'onboarding@resend.dev',
    githubClientId: '',
    githubClientSecret: '',
    googleClientId: '',
    googleClientSecret: '',
    public: {
      /** NUXT_PUBLIC_OAUTH=github,google shows those buttons; set their ids and secrets too. */
      oauth: '',
    },
  },
  // Better Auth's own calls carry no CSRF token: it checks their origin itself
  routeRules: { '/api/auth/**': { csurf: false } },
})
